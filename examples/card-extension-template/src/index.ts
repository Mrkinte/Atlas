import MyCard from "./MyCard.vue";
import MyCardEditor from "./MyCardEditor.vue";

window.AtlasCardRuntime.register({
  name: "MyCard",
  label: "模板卡片",
  display: MyCard,
  editor: MyCardEditor,
  minWidth: 2,
  minHeight: 2,
  defaultConfig: {
    text: "Hello Atlas",
  },
});
