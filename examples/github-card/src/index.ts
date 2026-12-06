import GitHubCard from "./GitHubCard.vue";
import GitHubCardEditor from "./GitHubCardEditor.vue";

window.AtlasCardRuntime.register({
  name: "GitHubCard",
  label: "GitHub 仓库",
  display: GitHubCard,
  editor: GitHubCardEditor,
  minWidth: 2,
  minHeight: 2,
  previewSpan: 1,
  defaultConfig: {
    repo: "Mrkinte/Atlas",
    title: "",
    showStats: true,
    showLatestCommit: true,
    refreshMinutes: 10,
  },
});
