export interface GitHubCardConfig {
  /** owner/repo，也接受完整仓库地址 */
  repo: string;
  title: string;
  showStats: boolean;
  showLatestCommit: boolean;
  /** 5~60 分钟，公共接口未认证限流 60 次/小时 */
  refreshMinutes: number;
}

export interface GitHubCommit {
  message: string;
  author: string;
  date: string;
  url: string;
}

export interface GitHubSnapshot {
  fullName: string;
  description: string;
  url: string;
  stars: number;
  forks: number;
  openIssues: number;
  language: string;
  latestCommit: GitHubCommit | null;
}
