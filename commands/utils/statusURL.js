const cp = require('child_process');
const fs = require('fs');

const GITHUB_API = 'https://api.github.com';
const GITLAB_API = 'https://gitlab.com/api/v4';
const GITHUB_REPO = /^(?:[a-z+]+:\/\/)?(?:[^@/]+@)?github\.com[:/]([^/]+)\/([^/]+?)(?:\.git)?\/?$/i;
const GITLAB_REPO = /^(?:[a-z+]+:\/\/)?(?:[^@/]+@)?gitlab\.com[:/]((?:[\w.][\w.-]*\/)+[\w.][\w.-]*?)(?:\.git)?\/?$/i;
// No credentials in the host part, so a URL with a password in it is never sent or printed
const STATUS_URL = /^https:\/\/[^\s/@]+\/\S*\/statuses\/[0-9a-f]{7,64}$/i;

function githubStatusURL(repoURL, sha) {
    const match = (repoURL || '').trim().match(GITHUB_REPO);
    if (!match || !sha) return '';
    return `${GITHUB_API}/repos/${match[1]}/${match[2]}/statuses/${sha}`;
}

function gitlabStatusURL(repoURL, sha) {
    const match = (repoURL || '').trim().match(GITLAB_REPO);
    // "api" is a reserved GitLab namespace, so such a URL is an API URL, not a repository
    if (!match || !sha || /^api\//i.test(match[1])) return '';
    return `${GITLAB_API}/projects/${encodeURIComponent(match[1])}/statuses/${sha}`;
}

function repoStatusURL(repoURL, sha) {
    return githubStatusURL(repoURL, sha) || gitlabStatusURL(repoURL, sha);
}

function originURL() {
    try {
        return cp.execSync('git remote get-url origin', { stdio: ['ignore', 'pipe', 'ignore'], encoding: 'utf-8' });
    } catch (error) {
        return '';
    }
}

// On pull_request runs the checkout is a temporary merge commit, so the check must go on the pull request's head commit
function pullRequestHeadSHA(env) {
    if (!/^pull_request(_target)?$/.test(env.GITHUB_EVENT_NAME || '') || !env.GITHUB_EVENT_PATH) return '';
    try {
        const sha = JSON.parse(fs.readFileSync(env.GITHUB_EVENT_PATH, 'utf-8')).pull_request.head.sha;
        return /^[0-9a-f]{40}$/i.test(sha) ? sha : '';
    } catch (error) {
        return '';
    }
}

function resolveStatusURL(env, sha, readOrigin = originURL) {
    if (env.GITHUB_URL) return env.GITHUB_URL;
    // Jenkins sets GIT_URL to the repository URL, not a status URL
    if (env.GIT_URL) return repoStatusURL(env.GIT_URL, sha) || (STATUS_URL.test(env.GIT_URL.trim()) ? env.GIT_URL.trim() : '');
    if (!sha) return '';
    if (env.GITHUB_REPOSITORY) {
        // GitHub Enterprise Server also sets GITHUB_REPOSITORY, and its repositories are not on github.com
        if ((env.GITHUB_SERVER_URL || 'https://github.com').replace(/\/+$/, '') !== 'https://github.com') return '';
        return `${GITHUB_API}/repos/${env.GITHUB_REPOSITORY}/statuses/${pullRequestHeadSHA(env) || sha}`;
    }
    // The backend routes a URL to GitLab only when it contains "gitlab", so self-hosted GitLab is left out
    if (env.GITLAB_CI === 'true' && (env.CI_API_V4_URL || '').replace(/\/+$/, '') === GITLAB_API && env.CI_PROJECT_ID) return `${GITLAB_API}/projects/${env.CI_PROJECT_ID}/statuses/${sha}`;
    // Only in CI, so a local run never posts a status on an unpushed commit
    if (env.CI && env.CI !== 'false') return repoStatusURL(readOrigin(), sha);
    return '';
}

module.exports = { resolveStatusURL, githubStatusURL, gitlabStatusURL };
