#!/usr/bin/env bash
#
# Atlas 发版与开发版触发入口
#
# 版本号唯一来源是 git tag（vX.Y.Z），解析规则与仓库根目录 Directory.Build.targets 保持一致。
# 本脚本只负责版本计算与推送标签，编译、打包全部由 GitHub Actions 完成：
#   - 开发版推送 vX.Y.Z-dev-<时间戳> 标签，产物仅上传到 Actions Artifacts，不同步 AtomGit；
#   - 正式版先把 script/UPDATE.md 提交为 chore(release): vX.Y.Z 的标记提交，
#     再推送 main 与 vX.Y.Z 标签，由 Actions 打包并发布 Release。
#
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR" || exit 1

# 脚本启动时已 cd 到仓库根目录，这里用相对路径给 git 命令使用
UPDATE_FILE="script/UPDATE.md"

MODE="dev"
MODE_SET=0
PREVIEW_ONLY=0
VERSION=""
BASE_TAG=""
RANGE=""
BUMP=""
NEXT_VERSION=""

log() { printf '%s\n' "$*"; }
die() {
    printf '错误: %s\n' "$*" >&2
    exit 1
}

usage() {
    cat <<'EOF'
用法: bash script/preview-build.sh [选项]

模式:
  --dev                触发开发版（默认）。创建并推送 dev-<时间戳> 标签，由 Actions 编译
  --release            发布正式版。按约定式提交计算下一个版本，确认后创建并推送标签
  --preview            只预览版本号，不创建标签（可配合 --release 预览下一个版本）

选项:
  -h, --help           显示本帮助

流程:
  1. 解析并预览版本号，人工确认后才继续
  2. 开发版：工作区必须干净，创建并推送 dev-<时间戳> 标签；
     编译、打包由 GitHub Actions 完成，产物仅在 Actions Artifacts 下载，不同步 AtomGit
  3. 正式版：要求 script/UPDATE.md 有待提交的更新日志，先提交为
     chore(release): vX.Y.Z 的标记提交，再推送 main 与标签；
     编译、打包与 Release 发布交给 GitHub Actions

版本约定:
  - 唯一来源是 git tag（vX.Y.Z），规则与 Directory.Build.targets 一致
  - 正式发版要求 main 分支、除 script/UPDATE.md 外工作区干净
  - 提交信息遵循约定式提交：
    BREAKING CHANGE 或 feat!: -> major，feat -> minor，其余 -> patch

示例:
  bash script/preview-build.sh                        # 推送 dev 标签，交给 Actions 编译
  bash script/preview-build.sh --preview              # 只看开发版版本号
  bash script/preview-build.sh --release --preview    # 只看下一个正式版本号
  bash script/preview-build.sh --release              # 提交更新日志、推送 main 与标签
EOF
}

ask_yes() {
    local prompt="$1" answer
    if ! read -r -p "$prompt [Y/n]: " answer; then
        printf '\n错误: 无法读取确认输入，请使用交互式终端运行\n' >&2
        exit 1
    fi
    answer="${answer:-y}"
    case "$answer" in
        [yY] | [yY][eE][sS]) return 0 ;;
        *) return 1 ;;
    esac
}

# ---------------------------------------------------------------------------
# 版本解析（与 Directory.Build.targets 同一套规则）
# ---------------------------------------------------------------------------
require_git() {
    command -v git >/dev/null 2>&1 || die "未找到 git"
    git rev-parse --git-dir >/dev/null 2>&1 || die "当前目录不是 git 仓库"
}

last_tag() {
    git describe --tags --exclude '*-dev-*' --match 'v*' --abbrev=0 2>/dev/null || true
}

dev_version() {
    local tag
    if tag="$(git describe --tags --exact-match --exclude '*-dev-*' --match 'v*' HEAD 2>/dev/null)"; then
        printf '%s\n' "${tag#v}"
        return 0
    fi
    tag="$(last_tag)"
    if [ -z "$tag" ]; then
        printf '0.0.0-dev\n'
        return 0
    fi
    if [ -z "$(git log --format=%s "${tag}..HEAD")" ]; then
        printf '%s-dev\n' "${tag#v}"
        return 0
    fi
    compute_next_version "$tag"
    printf '%s-dev\n' "$NEXT_VERSION"
}

check_release_env() {
    local branch other_changes
    branch="$(git branch --show-current)"
    if [ "$branch" != "main" ]; then
        die "只能在 main 分支发版，当前为 ${branch:-detached}"
    fi
    other_changes="$(git status --porcelain --untracked-files=no -- . ':(exclude)script/UPDATE.md')"
    if [ -n "$other_changes" ]; then
        printf '%s\n' "$other_changes" >&2
        die "除 script/UPDATE.md 外还有未提交改动，请先提交或暂存"
    fi
    git fetch --tags --quiet || die "拉取远端标签失败"
}

# UPDATE.md 是否有未提交改动（已暂存或未暂存都算）
update_pending() {
    [ -n "$(git status --porcelain -- "$UPDATE_FILE")" ]
}

# 把更新日志提交为发版标记，Actions 从标签指向的该提交读取 UPDATE.md 生成 Release 正文
update_changelog() {
    local version="$1"
    update_pending || die "script/UPDATE.md 没有待提交的更新日志，请先填写本版变更后再发版"
    git add -- "$UPDATE_FILE" || die "暂存 script/UPDATE.md 失败"
    git commit -m "chore(release): v${version}" -- "$UPDATE_FILE" \
        || die "提交更新日志失败"
    log "已提交更新日志：chore(release): v${version}"
}

# 按 conventional commits 推断 tag 之后的下一个版本，结果写入 BUMP / NEXT_VERSION
compute_next_version() {
    local tag="$1" range base major minor patch subjects subject_log

    range="${tag}..HEAD"
    base="${tag#v}"
    base="${base%%-*}"
    IFS=. read -r major minor patch <<<"$base"
    major="${major:-0}"
    minor="${minor:-0}"
    patch="${patch:-0}"

    subjects="$(git log --format=%s "$range")"
    subject_log="$(git log --format='%s%n%b' "$range")"
    if grep -qE 'BREAKING CHANGE|^[[:alnum:]_()-]+!:' <<<"$subject_log"; then
        BUMP="major"
        NEXT_VERSION="$((major + 1)).0.0"
    elif grep -qE '^feat' <<<"$subjects"; then
        BUMP="minor"
        NEXT_VERSION="${major}.$((minor + 1)).0"
    else
        BUMP="patch"
        NEXT_VERSION="${major}.${minor}.$((patch + 1))"
    fi
}

compute_release_version() {
    local tag range

    tag="$(last_tag)"
    if [ -z "$tag" ]; then
        if [ -z "$(git log --format=%s -n 1)" ]; then
            die "仓库没有任何提交"
        fi
        BASE_TAG=""
        RANGE="HEAD"
        BUMP="首个版本"
        NEXT_VERSION="1.0.0"
        return 0
    fi

    range="${tag}..HEAD"
    if [ -z "$(git log --format=%s "$range")" ]; then
        die "自 ${tag} 以来没有新提交，无需发版"
    fi

    BASE_TAG="$tag"
    RANGE="$range"
    compute_next_version "$tag"
}

# ---------------------------------------------------------------------------
# 参数解析
# ---------------------------------------------------------------------------
while [ $# -gt 0 ]; do
    case "$1" in
        -h | --help)
            usage
            exit 0
            ;;
        --dev)
            if [ "$MODE_SET" = 1 ] && [ "$MODE" != "dev" ]; then
                die "--dev 与 --release 不能同时使用"
            fi
            MODE="dev"
            MODE_SET=1
            ;;
        --release)
            if [ "$MODE_SET" = 1 ] && [ "$MODE" != "release" ]; then
                die "--dev 与 --release 不能同时使用"
            fi
            MODE="release"
            MODE_SET=1
            ;;
        --preview | --dry-run)
            PREVIEW_ONLY=1
            ;;
        *)
            die "未知参数: $1（使用 --help 查看用法）"
            ;;
    esac
    shift
done

require_git

# ---------------------------------------------------------------------------
# 版本预览与确认
# ---------------------------------------------------------------------------
if [ "$MODE" = "release" ]; then
    check_release_env
    compute_release_version
    VERSION="$NEXT_VERSION"

    log "发布模式：正式版"
    log "上一版本：${BASE_TAG:-（无，首个版本）}"
    if [ -n "$BASE_TAG" ]; then
        log "提交范围：${RANGE}（$(git rev-list --count "$RANGE") 个提交）"
    fi
    log "变更类型：${BUMP}"
    log "新版本：  v${VERSION}"

    if [ "$PREVIEW_ONLY" = "1" ]; then
        log "预览模式，未创建标签。"
        exit 0
    fi

    if ! update_pending; then
        die "script/UPDATE.md 没有待提交的更新日志，请先填写本版变更后再发版"
    fi

    ask_yes "确认创建并推送标签 v${VERSION}?" || die "已取消发版"
    if git rev-parse -q --verify "refs/tags/v${VERSION}" >/dev/null; then
        die "标签 v${VERSION} 已存在"
    fi

    update_changelog "$VERSION"
    git push origin main || die "推送 main 失败，请先确认远端分支状态"
    log "已推送 main（含更新日志）"

    git tag -a "v${VERSION}" -m "v${VERSION}"
    git push origin "v${VERSION}" || die "推送标签 v${VERSION} 失败"
    log "标签 v${VERSION} 已推送，构建与发布由 GitHub Actions 执行"
    exit 0
fi

VERSION="$(dev_version)"

# dev 仓库没有 v* 标签，Actions 无法从 git 推断基础版本，必须在这里固定下来
if [ "$VERSION" = "0.0.0-dev" ]; then
    die "本地缺少 vX.Y.Z 标签，无法确定开发版基础版本（先执行 git fetch --tags）"
fi

log "开发版模式"
log "当前分支：$(git branch --show-current)"
log "最近标签：$(last_tag)"
log "构建版本：${VERSION}"
log "本地不再编译，推送 dev 标签后由 GitHub Actions 编译，产物仅在 Actions Artifacts 下载。"

if [ "$PREVIEW_ONLY" = "1" ]; then
    log "预览模式，未创建标签。"
    exit 0
fi

# Actions 只能编译已提交内容，工作区有改动时先拦住，避免产物与预期不一致
if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
    die "工作区有未提交改动，请先提交后再触发开发版构建"
fi

DEV_TAG="v${VERSION%-dev}-dev-$(date -u +%Y%m%d-%H%M%S)"
if git rev-parse -q --verify "refs/tags/${DEV_TAG}" >/dev/null; then
    die "标签 ${DEV_TAG} 已存在"
fi

ask_yes "确认创建并推送标签 ${DEV_TAG}?" || die "已取消"
git tag -a "$DEV_TAG" -m "$DEV_TAG" || die "创建标签 ${DEV_TAG} 失败"
git push origin "$DEV_TAG" || die "推送标签 ${DEV_TAG} 失败"
log "标签 ${DEV_TAG} 已推送，编译由 GitHub Actions 执行，产物见该次运行的 Artifacts"
