import { defineCatalog, defineSchema } from "@json-render/core";
import {
  buttonPropsSchema,
  componentPropsSchema,
  containerPropsSchema,
  inputPropsSchema,
  textPropsSchema,
} from "./elements.ts";

/** 요소에는 type, props, children만 있다. */
const schema = defineSchema((s) => ({
  spec: s.object({
    root: s.string(),
    elements: s.record(
      s.object({
        type: s.ref("catalog.components"),
        props: s.propsOf("catalog.components"),
        children: s.array(s.string()),
      }),
    ),
  }),
  catalog: s.object({
    components: s.map({ props: s.zod(), description: s.string() }),
    actions: s.map({ description: s.string() }),
  }),
}));

export const catalog = defineCatalog(schema, {
  components: {
    Container: {
      props: containerPropsSchema,
      description: "자식을 세로나 가로로 쌓는 상자",
    },
    Text: { props: textPropsSchema, description: "글자" },
    Button: { props: buttonPropsSchema, description: "버튼" },
    Input: { props: inputPropsSchema, description: "라벨이 있는 입력창" },
    Component: {
      props: componentPropsSchema,
      description: "저장한 컴포넌트 참조. 그리기 전에 펼친다",
    },
  },
  actions: {},
});
