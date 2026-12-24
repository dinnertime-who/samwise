//! 연 워크스페이스와 쓰기 잠금. 저장, 옮기기, 지우기는 `Locked`를 가진 한 곳만 한다.

use std::collections::{BTreeMap, HashMap};
use std::fs;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard, PoisonError};

use serde::Serialize;

use super::disk::{check_no_symlink, hash_of, parse_header, read_file, write_file};
use super::fonts::FontStamps;
use super::scan::{Scan, scan};
use super::{FileProblem, Id, ProblemReason, ProjectEntry, SpecFile, SpecRef, Trash};
use crate::error::{AppError, Result};

pub struct SpecStore {
    open: Mutex<Option<Open>>,
    trash: Trash,
}

/// 연 워크스페이스. `seen`은 화면이 알고 있는 모습이다.
struct Open {
    root: PathBuf,
    seen: Seen,
}

struct Seen {
    workspace_id: Id,
    projects: Vec<ProjectEntry>,
    problems: Vec<FileProblem>,
    folders: HashMap<Id, String>,
    hashes: BTreeMap<String, (SpecRef, String)>,
    fonts: FontStamps,
    missing: bool,
    broken: bool,
}

impl From<&Scan> for Seen {
    fn from(scan: &Scan) -> Self {
        Self {
            workspace_id: scan.workspace_id.clone(),
            projects: scan.projects.clone(),
            problems: scan.problems.clone(),
            folders: scan.openable_projects().clone(),
            hashes: scan.hashes.clone(),
            fonts: scan.fonts.clone(),
            missing: false,
            broken: false,
        }
    }
}

impl Seen {
    /// `project.json`이 깨진 동안에도 그 프로젝트의 고친 문서를 저장할 수 있게 폴더를 기억한다.
    fn keep_unreadable_folders(&mut self, before: &Seen) {
        for (id, folder) in &before.folders {
            let unreadable = |entry: &ProjectEntry| entry.folder == *folder && entry.id.is_none();
            if self.projects.iter().any(unreadable) {
                self.folders.insert(id.clone(), folder.clone());
            }
        }
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Saved {
    pub hash: String,
    pub modified_at: u64,
}

/// 앱 밖에서 바뀐 것.
#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceChanged {
    pub changed: Vec<SpecRef>,
    pub removed: Vec<SpecRef>,
    /// 프로젝트나 열지 못한 파일의 목록이 달라졌다. 다시 읽어야 한다.
    pub needs_reload: bool,
    pub workspace_missing: bool,
    /// `fonts/`의 글꼴 파일이 달라졌다.
    pub fonts_changed: bool,
}

impl SpecStore {
    pub fn new(trash: Trash) -> Self {
        Self {
            open: Mutex::new(None),
            trash,
        }
    }

    fn guard(&self) -> MutexGuard<'_, Option<Open>> {
        // 잠근 채 멈춘 작업이 있어도 파일은 온전하다. 해시 확인이 다음 저장을 지킨다.
        self.open.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// 폴더를 읽고 성공하면 연 워크스페이스를 바꾼다. 실패하면 열어 둔 것이 그대로다.
    pub fn open(&self, path: &Path) -> Result<(PathBuf, Scan)> {
        let root = path
            .canonicalize()
            .map_err(|_| AppError::FolderMissing(path.display().to_string()))?;
        let mut open = self.guard();
        let scan = scan(&root)?;
        *open = Some(Open {
            root: root.clone(),
            seen: Seen::from(&scan),
        });
        Ok((root, scan))
    }

    pub fn close(&self) {
        *self.guard() = None;
    }

    /// 다른 저장, 옮기기, 지우기가 끝날 때까지 기다린다.
    pub fn locked(&self) -> Result<Locked<'_>> {
        let open = self.guard();
        if open.is_none() {
            return Err(AppError::NoWorkspace);
        }
        Ok(Locked {
            open,
            trash: self.trash,
        })
    }

    /// 마지막으로 화면에 알린 뒤 앱 밖에서 바뀐 것. 앱이 직접 쓴 내용은 해시가 같아 빠진다.
    pub fn poll_changes(&self) -> Option<WorkspaceChanged> {
        let mut open = self.guard();
        let open = open.as_mut()?;
        if !open.root.is_dir() {
            let first = !std::mem::replace(&mut open.seen.missing, true);
            return first.then(|| WorkspaceChanged {
                workspace_missing: true,
                ..WorkspaceChanged::default()
            });
        }
        let Ok(scan) = scan(&open.root) else {
            let first = !std::mem::replace(&mut open.seen.broken, true);
            return first.then(|| WorkspaceChanged {
                needs_reload: true,
                ..WorkspaceChanged::default()
            });
        };
        let mut seen = Seen::from(&scan);
        let old = &open.seen;
        let changes = WorkspaceChanged {
            changed: seen
                .hashes
                .iter()
                .filter(|(path, (_, hash))| {
                    old.hashes.get(*path).is_none_or(|(_, seen)| seen != hash)
                })
                .map(|(_, (spec_ref, _))| spec_ref.clone())
                .collect(),
            // 열지 않게 된 파일은 남아 있으므로 지워진 것만 알린다.
            removed: old
                .hashes
                .iter()
                .filter(|(path, _)| !seen.hashes.contains_key(*path))
                .filter(|(path, _)| fs::symlink_metadata(open.root.join(path)).is_err())
                .map(|(_, (spec_ref, _))| spec_ref.clone())
                .collect(),
            needs_reload: old.missing
                || old.broken
                || old.workspace_id != seen.workspace_id
                || old.projects != seen.projects
                || old.problems != seen.problems,
            workspace_missing: false,
            fonts_changed: old.fonts != seen.fonts,
        };
        seen.keep_unreadable_folders(&open.seen);
        open.seen = seen;
        let quiet = changes.changed.is_empty() && changes.removed.is_empty();
        (!quiet || changes.needs_reload || changes.fonts_changed).then_some(changes)
    }
}

/// 쓰기 잠금을 잡은 동안의 워크스페이스.
pub struct Locked<'a> {
    open: MutexGuard<'a, Option<Open>>,
    trash: Trash,
}

impl Locked<'_> {
    fn state(&self) -> &Open {
        self.open.as_ref().expect("locked()가 확인한다")
    }

    fn seen_mut(&mut self) -> &mut Seen {
        &mut self.open.as_mut().expect("locked()가 확인한다").seen
    }

    pub fn root(&self) -> &Path {
        &self.state().root
    }

    pub fn workspace_id(&self) -> &Id {
        &self.state().seen.workspace_id
    }

    /// 폴더를 다시 읽고, 돌려준 모습을 화면이 아는 것으로 삼는다.
    pub fn rescan(&mut self) -> Result<Scan> {
        let scan = scan(self.root())?;
        let mut seen = Seen::from(&scan);
        seen.keep_unreadable_folders(&self.state().seen);
        *self.seen_mut() = seen;
        Ok(scan)
    }

    pub fn trash(&self, path: &Path) -> Result<()> {
        (self.trash)(path)
    }

    /// 워크스페이스 기준 경로. 모르는 프로젝트이거나 폴더에 다른 프로젝트가 들어왔으면 `FileMissing`.
    pub fn relative_path(&self, spec_ref: &SpecRef) -> Result<PathBuf> {
        let Some(project_id) = spec_ref.project_id() else {
            return Ok(spec_ref.relative_path(None));
        };
        let missing = || AppError::FileMissing(format!("프로젝트 {}", project_id.as_str()));
        let folder = self
            .state()
            .seen
            .folders
            .get(project_id)
            .ok_or_else(missing)?;
        let project = PathBuf::from("projects").join(folder).join("project.json");
        check_no_symlink(self.root(), &project)?;
        let current = read_file(&self.root().join(&project))?;
        if current
            .and_then(|file| parse_header(&file.bytes).ok())
            .is_some_and(|id| id != *project_id)
        {
            return Err(missing());
        }
        Ok(spec_ref.relative_path(Some(folder)))
    }

    fn expected_id<'b>(&'b self, spec_ref: &'b SpecRef) -> &'b Id {
        match spec_ref {
            SpecRef::Workspace => &self.state().seen.workspace_id,
            SpecRef::Project { project_id } => project_id,
            SpecRef::Component { id, .. }
            | SpecRef::Page { id, .. }
            | SpecRef::Role { id, .. }
            | SpecRef::Scenario { id, .. } => id,
        }
    }

    pub fn read(&self, spec_ref: &SpecRef) -> Result<SpecFile> {
        let relative = self.relative_path(spec_ref)?;
        check_no_symlink(self.root(), &relative)?;
        let path = self.root().join(&relative);
        let display = path.display().to_string();
        let file = read_file(&path)?.ok_or_else(|| AppError::FileMissing(display.clone()))?;
        let hash = hash_of(&file.bytes);
        let invalid = |reason| match reason {
            ProblemReason::NewerFormat => AppError::NewerFormat(display.clone()),
            reason => AppError::FileInvalid {
                path: display.clone(),
                reason,
                hash: hash.clone(),
            },
        };
        if parse_header(&file.bytes).map_err(invalid)? != *self.expected_id(spec_ref) {
            return Err(invalid(ProblemReason::IdMismatch));
        }
        let text = String::from_utf8(file.bytes).map_err(|_| invalid(ProblemReason::Unreadable))?;
        Ok(SpecFile {
            spec_ref: spec_ref.clone(),
            hash,
            modified_at: file.modified_at,
            text,
        })
    }

    /// `expected`는 화면이 마지막으로 읽은 내용의 해시다. 새 파일이면 `None`.
    pub fn save(
        &mut self,
        spec_ref: &SpecRef,
        text: &str,
        expected: Option<&str>,
    ) -> Result<Saved> {
        let id = parse_header(text.as_bytes()).map_err(|reason| match reason {
            ProblemReason::NewerFormat => AppError::NewerFormat("저장할 내용".into()),
            reason => AppError::InvalidSpec(reason),
        })?;
        if id != *self.expected_id(spec_ref) {
            return Err(AppError::InvalidSpec(ProblemReason::IdMismatch));
        }
        let relative = self.relative_path(spec_ref)?;
        if expected.is_none() && !matches!(spec_ref, SpecRef::Project { .. }) {
            self.create_kind_folder(&relative)?;
        }
        let modified_at = write_file(self.root(), &relative, text.as_bytes(), expected)?;
        let hash = hash_of(text.as_bytes());
        self.remember(spec_ref, &relative, hash.clone());
        Ok(Saved { hash, modified_at })
    }

    /// git은 빈 폴더를 남기지 않으므로 새 파일의 `pages/` 같은 폴더는 없을 수 있다.
    /// 프로젝트 폴더는 만들지 않는다. 지운 프로젝트가 되살아난다.
    fn create_kind_folder(&self, relative: &Path) -> Result<()> {
        let Some(folder) = relative
            .parent()
            .filter(|path| !path.as_os_str().is_empty())
        else {
            return Ok(());
        };
        check_no_symlink(self.root(), folder)?;
        let path = self.root().join(folder);
        match fs::create_dir(&path) {
            Ok(()) => Ok(()),
            Err(error) if error.kind() == ErrorKind::AlreadyExists => Ok(()),
            Err(error) => Err(AppError::write_failed(&path, error)),
        }
    }

    fn remember(&mut self, spec_ref: &SpecRef, relative: &Path, hash: String) {
        let key = relative.to_string_lossy().into_owned();
        let seen = self.seen_mut();
        seen.problems.retain(|problem| problem.path != key);
        seen.hashes.insert(key, (spec_ref.clone(), hash));
    }

    fn forget(&mut self, relative: &Path) {
        let key = relative.to_string_lossy().into_owned();
        self.seen_mut().hashes.remove(&key);
    }

    /// 화면이 읽은 그대로인 파일의 전체 경로.
    fn unchanged_file(&self, relative: &Path, expected: &str) -> Result<PathBuf> {
        check_no_symlink(self.root(), relative)?;
        let path = self.root().join(relative);
        let display = path.display().to_string();
        let file = read_file(&path)?.ok_or_else(|| AppError::FileMissing(display.clone()))?;
        let hash = hash_of(&file.bytes);
        if hash != expected {
            return Err(AppError::FileChanged {
                path: display,
                hash,
            });
        }
        if parse_header(&file.bytes) == Err(ProblemReason::NewerFormat) {
            return Err(AppError::NewerFormat(display));
        }
        Ok(path)
    }

    /// 컴포넌트 파일 하나를 다른 소속으로 옮긴다. 이름 바꾸기 한 번이라 도중에 꺼져도 파일은
    /// 한쪽에 남는다.
    pub fn move_component(
        &mut self,
        id: &Id,
        from: Option<&Id>,
        to: Option<&Id>,
        expected: &str,
    ) -> Result<SpecFile> {
        let component = |project_id: Option<&Id>| SpecRef::Component {
            project_id: project_id.cloned(),
            id: id.clone(),
        };
        let source_ref = component(from);
        let target_ref = component(to);
        let source = self.relative_path(&source_ref)?;
        let target = self.relative_path(&target_ref)?;
        let source_path = self.unchanged_file(&source, expected)?;
        // 열 수 없는 파일은 옮기지 않는다.
        self.read(&source_ref)?;
        let target_path = self.root().join(&target);
        check_no_symlink(self.root(), &target)?;
        if fs::symlink_metadata(&target_path).is_ok() {
            return Err(AppError::FileExists(target_path.display().to_string()));
        }
        self.reject_component_in_other_projects(id, &[&source, &target])?;
        self.create_kind_folder(&target)?;
        fs::rename(&source_path, &target_path)
            .map_err(|error| AppError::write_failed(&target_path, error))?;
        self.forget(&source);
        self.remember(&target_ref, &target, expected.to_owned());
        self.read(&target_ref)
    }

    /// 열지 못하는 프로젝트까지 폴더를 모두 본다.
    fn reject_component_in_other_projects(&self, id: &Id, except: &[&PathBuf]) -> Result<()> {
        let projects = self.root().join("projects");
        let entries = match fs::read_dir(&projects) {
            Ok(entries) => entries,
            Err(error) if error.kind() == ErrorKind::NotFound => return Ok(()),
            Err(error) => return Err(AppError::read_failed(&projects, error)),
        };
        for entry in entries {
            let entry = entry.map_err(|error| AppError::read_failed(&projects, error))?;
            let relative = Path::new("projects")
                .join(entry.file_name())
                .join("components")
                .join(format!("{}.json", id.as_str()));
            let path = self.root().join(&relative);
            if !except.contains(&&relative) && fs::symlink_metadata(&path).is_ok() {
                return Err(AppError::DuplicateId(path.display().to_string()));
            }
        }
        Ok(())
    }

    /// 컴포넌트, 페이지, 권한, 시나리오 파일을 휴지통으로 옮긴다.
    pub fn trash_spec(&mut self, spec_ref: &SpecRef, expected: &str) -> Result<()> {
        if matches!(spec_ref, SpecRef::Workspace | SpecRef::Project { .. }) {
            return Err(AppError::Unsupported);
        }
        let relative = self.relative_path(spec_ref)?;
        let path = self.unchanged_file(&relative, expected)?;
        self.trash(&path)?;
        self.forget(&relative);
        Ok(())
    }
}
