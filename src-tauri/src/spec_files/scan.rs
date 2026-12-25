//! 워크스페이스 폴더 전체를 읽는다.

use std::collections::{BTreeMap, HashMap};
use std::fs;
use std::io::ErrorKind;
use std::path::Path;

use super::disk::{check_no_symlink, hash_of, parse_header, read_file};
use super::fonts::{FontStamps, font_stamps};
use super::{FileProblem, Id, ProblemReason, ProjectEntry, SpecFile, SpecRef};
use crate::error::{AppError, Result};

/// 워크스페이스의 형식 버전, id, 이름을 담은 JSON. 이 파일이 있는 폴더가 워크스페이스다.
pub const WORKSPACE_FILE: &str = "workspace.samwise";
pub const WORKSPACE_EXTENSION: &str = "samwise";

/// 폴더를 한 번 읽은 결과.
pub struct Scan {
    pub workspace_id: Id,
    pub workspace: SpecFile,
    pub projects: Vec<ProjectEntry>,
    /// 열 수 있는 파일. `workspace.samwise`은 빠진다.
    pub files: Vec<SpecFile>,
    pub problems: Vec<FileProblem>,
    /// id가 겹치지 않아 열 수 있는 프로젝트의 폴더.
    folders: HashMap<Id, String>,
    /// 읽은 파일 전부의 해시. 열지 못한 파일도 바뀜을 알리려고 넣는다.
    pub(super) hashes: BTreeMap<String, (SpecRef, String)>,
    pub(super) fonts: FontStamps,
}

impl Scan {
    /// id가 겹치지 않아 열 수 있는 프로젝트와 그 폴더.
    pub fn openable_projects(&self) -> &HashMap<Id, String> {
        &self.folders
    }
}

/// `workspace.samwise`을 열 수 없으면 오류다. 그 밖의 파일은 `problems`에 이유를 담고 넘어간다.
pub fn scan(root: &Path) -> Result<Scan> {
    if !root.is_dir() {
        return Err(AppError::FolderMissing(root.display().to_string()));
    }
    let (workspace_id, workspace) = read_workspace_file(root)?;
    let mut scan = Scan {
        workspace_id,
        workspace,
        projects: Vec::new(),
        files: Vec::new(),
        problems: Vec::new(),
        folders: HashMap::new(),
        hashes: BTreeMap::new(),
        fonts: font_stamps(root),
    };
    let hash = scan.workspace.hash.clone();
    scan.hashes
        .insert(WORKSPACE_FILE.to_owned(), (SpecRef::Workspace, hash));
    scan.read_kind(root, None, "components", |id| SpecRef::Component {
        project_id: None,
        id,
    });
    scan.read_projects(root);
    Ok(scan)
}

fn read_workspace_file(root: &Path) -> Result<(Id, SpecFile)> {
    let relative = Path::new(WORKSPACE_FILE);
    let path = root.join(relative);
    let broken = |reason| AppError::WorkspaceBroken(reason);
    check_no_symlink(root, relative).map_err(|_| broken(ProblemReason::Symlink))?;
    let file = read_file(&path)
        .map_err(|_| broken(ProblemReason::Unreadable))?
        .ok_or_else(|| AppError::NotWorkspace(root.display().to_string()))?;
    let id = parse_header(&file.bytes).map_err(|reason| match reason {
        ProblemReason::NewerFormat => AppError::NewerFormat(path.display().to_string()),
        reason => broken(reason),
    })?;
    let hash = hash_of(&file.bytes);
    let text = String::from_utf8(file.bytes).map_err(|_| broken(ProblemReason::Unreadable))?;
    Ok((
        id,
        SpecFile {
            spec_ref: SpecRef::Workspace,
            hash,
            modified_at: file.modified_at,
            text,
        },
    ))
}

/// 폴더 안의 이름을 정렬해 돌려준다. 폴더가 없으면 비어 있다. 숨은 항목은 뺀다.
fn list_names(path: &Path) -> std::io::Result<Vec<String>> {
    let entries = match fs::read_dir(path) {
        Ok(entries) => entries,
        Err(error) if error.kind() == ErrorKind::NotFound => return Ok(Vec::new()),
        Err(error) => return Err(error),
    };
    let mut names = Vec::new();
    for entry in entries {
        let name = entry?.file_name().to_string_lossy().into_owned();
        if !name.starts_with('.') {
            names.push(name);
        }
    }
    names.sort();
    Ok(names)
}

fn is_symlink(path: &Path) -> bool {
    fs::symlink_metadata(path).is_ok_and(|metadata| metadata.is_symlink())
}

impl Scan {
    fn problem(&mut self, path: String, reason: ProblemReason, folder: Option<&str>) {
        self.problems.push(FileProblem {
            path,
            reason,
            project_folder: folder.map(str::to_owned),
        });
    }

    /// 링크가 아닌 폴더의 이름 목록. 열지 못하면 이유를 남기고 비운다.
    fn open_folder(&mut self, root: &Path, relative: &str, folder: Option<&str>) -> Vec<String> {
        let path = root.join(relative);
        if is_symlink(&path) {
            self.problem(relative.to_owned(), ProblemReason::Symlink, folder);
            return Vec::new();
        }
        list_names(&path).unwrap_or_else(|_| {
            self.problem(relative.to_owned(), ProblemReason::Unreadable, folder);
            Vec::new()
        })
    }

    fn read_kind(
        &mut self,
        root: &Path,
        folder: Option<&str>,
        kind: &str,
        spec_ref: impl Fn(Id) -> SpecRef,
    ) {
        let directory = match folder {
            Some(folder) => format!("projects/{folder}/{kind}"),
            None => kind.to_owned(),
        };
        for name in self.open_folder(root, &directory, folder) {
            let Some(stem) = name.strip_suffix(".json") else {
                continue;
            };
            let relative = format!("{directory}/{name}");
            let Some(id) = Id::new(stem) else {
                self.problem(relative, ProblemReason::InvalidId, folder);
                continue;
            };
            if let Err(reason) = self.read_spec_file(root, &relative, spec_ref(id.clone()), &id) {
                self.problem(relative, reason, folder);
            }
        }
    }

    fn read_spec_file(
        &mut self,
        root: &Path,
        relative: &str,
        spec_ref: SpecRef,
        expected_id: &Id,
    ) -> std::result::Result<(), ProblemReason> {
        let path = root.join(relative);
        if is_symlink(&path) {
            return Err(ProblemReason::Symlink);
        }
        let file = read_file(&path)
            .ok()
            .flatten()
            .ok_or(ProblemReason::Unreadable)?;
        let hash = hash_of(&file.bytes);
        self.hashes
            .insert(relative.to_owned(), (spec_ref.clone(), hash.clone()));
        if parse_header(&file.bytes)? != *expected_id {
            return Err(ProblemReason::IdMismatch);
        }
        let text = String::from_utf8(file.bytes).map_err(|_| ProblemReason::Unreadable)?;
        self.files.push(SpecFile {
            spec_ref,
            hash,
            modified_at: file.modified_at,
            text,
        });
        Ok(())
    }

    fn read_projects(&mut self, root: &Path) {
        let mut found = Vec::new();
        for folder in self.open_folder(root, "projects", None) {
            let relative = format!("projects/{folder}");
            let path = root.join(&relative);
            if is_symlink(&path) {
                self.problem(relative, ProblemReason::Symlink, Some(&folder));
                self.projects.push(ProjectEntry { folder, id: None });
            } else if path.is_dir() {
                let id = self.read_project_id(root, &folder);
                self.projects.push(ProjectEntry {
                    folder: folder.clone(),
                    id: id.clone(),
                });
                found.extend(id.map(|id| (id, folder)));
            }
        }
        let mut counts: HashMap<Id, usize> = HashMap::new();
        for (id, _) in &found {
            *counts.entry(id.clone()).or_default() += 1;
        }
        for (id, folder) in found {
            if counts[&id] > 1 {
                let path = format!("projects/{folder}/project.json");
                self.problem(path, ProblemReason::DuplicateProjectId, Some(&folder));
            } else {
                self.read_project(root, &id, &folder);
                self.folders.insert(id, folder);
            }
        }
    }

    fn read_project_id(&mut self, root: &Path, folder: &str) -> Option<Id> {
        let relative = format!("projects/{folder}/project.json");
        let path = root.join(&relative);
        let id = if is_symlink(&path) {
            Err(ProblemReason::Symlink)
        } else {
            match read_file(&path) {
                Ok(Some(file)) => parse_header(&file.bytes).and_then(|id| {
                    std::str::from_utf8(&file.bytes)
                        .map(|_| id)
                        .map_err(|_| ProblemReason::Unreadable)
                }),
                Ok(None) => Err(ProblemReason::MissingProjectFile),
                Err(_) => Err(ProblemReason::Unreadable),
            }
        };
        id.map_err(|reason| self.problem(relative, reason, Some(folder)))
            .ok()
    }

    fn read_project(&mut self, root: &Path, id: &Id, folder: &str) {
        let project_id = id.clone();
        let spec_ref = SpecRef::Project { project_id };
        let relative = format!("projects/{folder}/project.json");
        if let Err(reason) = self.read_spec_file(root, &relative, spec_ref, id) {
            self.problem(relative, reason, Some(folder));
        }
        self.read_kind(root, Some(folder), "components", |file_id| {
            SpecRef::Component {
                project_id: Some(id.clone()),
                id: file_id,
            }
        });
        self.read_kind(root, Some(folder), "pages", |file_id| SpecRef::Page {
            project_id: id.clone(),
            id: file_id,
        });
        self.read_kind(root, Some(folder), "roles", |file_id| SpecRef::Role {
            project_id: id.clone(),
            id: file_id,
        });
        self.read_kind(root, Some(folder), "scenarios", |file_id| {
            SpecRef::Scenario {
                project_id: id.clone(),
                id: file_id,
            }
        });
    }
}
