const { resolveStatusURL, githubStatusURL, gitlabStatusURL } = require('./../commands/utils/statusURL');

const SHA = '0123456789abcdef0123456789abcdef01234567';
const STATUS = `https://api.github.com/repos/acme/shop/statuses/${SHA}`;
const GL_STATUS = `https://gitlab.com/api/v4/projects/acme%2Fshop/statuses/${SHA}`;
const noOrigin = () => { throw new Error('origin must not be read'); };

describe('commit status URL', () => {
	test.each([
		'https://github.com/acme/shop.git',
		'https://github.com/acme/shop',
		'git@github.com:acme/shop.git',
		'ssh://git@github.com/acme/shop.git',
		'https://x-access-token:abc@github.com/acme/shop.git',
	])('GitHub remote %s', (url) => {
		expect(githubStatusURL(url, SHA)).toBe(STATUS);
	});

	test.each([
		'https://gitlab.com/acme/shop.git',
		'git@gitlab.com:acme/shop.git',
	])('GitLab remote %s', (url) => {
		expect(gitlabStatusURL(url, SHA)).toBe(GL_STATUS);
	});

	test('GitLab subgroups are encoded and API URLs are not repositories', () => {
		expect(gitlabStatusURL('https://gitlab.com/acme/web/shop.git', SHA)).toBe(`https://gitlab.com/api/v4/projects/acme%2Fweb%2Fshop/statuses/${SHA}`);
		expect(gitlabStatusURL('https://gitlab.com/api/v4/projects/1', SHA)).toBe('');
	});

	test('GITHUB_URL set by the user wins', () => {
		expect(resolveStatusURL({ GITHUB_URL: 'https://example.com/s', GIT_URL: 'https://github.com/a/b.git', CI: 'true' }, SHA, noOrigin)).toBe('https://example.com/s');
	});

	test('Jenkins GIT_URL repository becomes the status URL', () => {
		expect(resolveStatusURL({ GIT_URL: 'https://github.com/acme/shop.git' }, SHA, noOrigin)).toBe(STATUS);
		expect(resolveStatusURL({ GIT_URL: 'git@gitlab.com:acme/shop.git' }, SHA, noOrigin)).toBe(GL_STATUS);
	});

	test('GIT_URL that is already a status URL is passed through', () => {
		const url = 'https://github.acme.com/api/v3/repos/a/b/statuses/abc1234';
		expect(resolveStatusURL({ GIT_URL: url }, SHA, noOrigin)).toBe(url);
	});

	test.each([
		'https://bitbucket.org/acme/shop.git',
		'https://user:secret@bitbucket.org/acme/shop.git',
		'https://github.acme.com/acme/shop.git',
		'https://user:secret@github.acme.com/api/v3/repos/a/b/statuses/abc1234',
	])('any other GIT_URL sends nothing: %s', (url) => {
		expect(resolveStatusURL({ GIT_URL: url, GITHUB_REPOSITORY: 'acme/shop', CI: 'true' }, SHA, noOrigin)).toBe('');
	});

	test('GitHub Actions', () => {
		expect(resolveStatusURL({ GITHUB_REPOSITORY: 'acme/shop', CI: 'true' }, SHA, noOrigin)).toBe(STATUS);
	});

	test('GitLab CI on gitlab.com uses its project id, self-hosted sends nothing', () => {
		expect(resolveStatusURL({ GITLAB_CI: 'true', CI_API_V4_URL: 'https://gitlab.com/api/v4', CI_PROJECT_ID: '42', CI: 'true' }, SHA, noOrigin)).toBe(`https://gitlab.com/api/v4/projects/42/statuses/${SHA}`);
		expect(resolveStatusURL({ GITLAB_CI: 'true', CI_API_V4_URL: 'https://git.acme.com/api/v4', CI_PROJECT_ID: '42', CI: 'true' }, SHA, () => 'git@git.acme.com:acme/shop.git')).toBe('');
	});

	test('other CI reads the origin remote', () => {
		expect(resolveStatusURL({ CI: 'true' }, SHA, () => 'git@github.com:acme/shop.git\n')).toBe(STATUS);
		expect(resolveStatusURL({ CI: '1' }, SHA, () => 'https://gitlab.com/acme/shop.git')).toBe(GL_STATUS);
		expect(resolveStatusURL({ CI: 'true' }, SHA, () => 'https://bitbucket.org/acme/shop.git')).toBe('');
	});

	test('outside CI, or without a commit, nothing is built', () => {
		expect(resolveStatusURL({}, SHA, noOrigin)).toBe('');
		expect(resolveStatusURL({ CI: 'false' }, SHA, noOrigin)).toBe('');
		expect(resolveStatusURL({ GITHUB_REPOSITORY: 'acme/shop' }, '', noOrigin)).toBe('');
	});
});
