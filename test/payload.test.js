const { buildRenderPayload, toDownloadKey, toRenderBaseURL, globalsListNamesAreDistinct } = require('./../commands/storybook');

const git = {
	branch: 'main',
	baselineBranch: '',
	commitId: 'abc1234',
	commitAuthor: 'dev',
	commitMessage: 'msg',
	githubURL: '',
};

const baseConfig = {
	browsers: ['Chrome', 'firefox'],
	resolutions: [[1920, 1080], [1280, 0]],
	waitForTimeout: 0,
	customViewports: [],
};

describe('render payload', () => {
	const savedToken = process.env.PROJECT_TOKEN;
	beforeAll(() => { process.env.PROJECT_TOKEN = 'token-123'; });
	afterAll(() => { process.env.PROJECT_TOKEN = savedToken; });

	test.each([
		['http://localhost:6006/', 'http://localhost:6006/'],
		['http://localhost:6006', 'http://localhost:6006/'],
		['https://host/storybook/', 'https://host/storybook/'],
		['https://host/storybook', 'https://host/storybook/'],
	])('toRenderBaseURL(%s) -> %s', (input, expected) => {
		expect(toRenderBaseURL(input)).toBe(expected);
	});

	test('toDownloadKey extracts the S3 object key from the presigned URL', () => {
		const url = 'https://bucket.s3.amazonaws.com/org-1/2/static-builds/abc.zip?X-Amz-Signature=sig';
		expect(toDownloadKey(url)).toBe('org-1/2/static-builds/abc.zip');
	});

	test('static build payload has upload source and no screenshotNames key', () => {
		const payload = buildRenderPayload({
			storybookConfig: baseConfig,
			storyIds: ['a--b'],
			source: { downloadURL: 'org-1/2/static-builds/abc.zip', uploadId: 'abc' },
			git,
			buildName: '',
			tunnel: {},
			maxStories: 100,
		});

		expect(payload).toEqual({
			downloadURL: 'org-1/2/static-builds/abc.zip',
			uploadId: 'abc',
			projectToken: 'token-123',
			storybookConfig: {
				browsers: ['chrome', 'firefox'],
				resolutions: [{ width: 1920, height: 1080 }, { width: 1280, height: 0 }],
				storyIds: ['a--b'],
				waitForTimeout: 0,
				customViewports: [],
				useOnlyCustomViewports: undefined,
				lazyLoadedStories: [],
				useGlobals: true,
				backgroundTheme: 'light',
			},
			git,
			buildName: '',
			tunnel: {},
			maxStories: 100,
		});
		expect(Object.keys(payload.storybookConfig)).not.toContain('screenshotNames');
	});

	test('waitForPageRender from the config is sent to the renderer', () => {
		const payload = buildRenderPayload({
			storybookConfig: { ...baseConfig, waitForPageRender: 90000 },
			storyIds: ['a--b'],
			source: { downloadURL: 'org-1/2/static-builds/abc.zip', uploadId: 'abc' },
			git,
			buildName: '',
			tunnel: {},
			maxStories: 100,
		});
		expect(payload.storybookConfig.waitForPageRender).toBe(90000);
	});

	test('globals from the config are sent, and the key is absent without them', () => {
		const args = { storyIds: ['a--b'], source: { downloadURL: 'org-1/2/static-builds/abc.zip', uploadId: 'abc' }, git, buildName: '', tunnel: {}, maxStories: 100 };
		const withGlobals = buildRenderPayload({ ...args, storybookConfig: { ...baseConfig, globals: { theme: 'brandBlue', backgrounds: { value: 'dark' } } } });
		expect(withGlobals.storybookConfig.globals).toEqual({ theme: 'brandBlue', backgrounds: { value: 'dark' } });
		expect(Object.keys(buildRenderPayload({ ...args, storybookConfig: baseConfig }).storybookConfig)).not.toContain('globals');
		expect(Object.keys(buildRenderPayload({ ...args, storybookConfig: { ...baseConfig, globals: {} } }).storybookConfig)).not.toContain('globals');
	});

	test('custom globals without backgroundTheme do not force the light background', () => {
		const args = { storyIds: ['a--b'], source: { downloadURL: 'org-1/2/static-builds/abc.zip', uploadId: 'abc' }, git, buildName: '', tunnel: {}, maxStories: 100 };
		const config = (extra) => buildRenderPayload({ ...args, storybookConfig: { ...baseConfig, ...extra } }).storybookConfig;
		expect(config({}).useGlobals).toBe(true);
		expect(config({ globals: { theme: 'brand' } }).useGlobals).toBe(false);
		expect(config({ globals: {} }).useGlobals).toBe(true);
		// an explicit backgroundTheme or useGlobals is still honoured next to custom globals
		expect(config({ globals: { theme: 'brand' }, backgroundTheme: 'dark' })).toMatchObject({ useGlobals: true, backgroundTheme: 'dark' });
		expect(config({ globals: { theme: 'brand' }, useGlobals: true })).toMatchObject({ useGlobals: true, backgroundTheme: 'light' });
	});

	// test/fixtures/payload-before-globals-list.json holds the payloads of the CLI before the list form, written by that code
	const payloadsBeforeGlobalsList = require('./fixtures/payload-before-globals-list.json');

	test('the fixture covers globals x backgroundTheme x useGlobals', () => {
		expect(payloadsBeforeGlobalsList).toHaveLength(6 * 4 * 2);
	});

	test.each(payloadsBeforeGlobalsList.map(({ config, payload }) => [JSON.stringify(config), config, payload]))('config %s gives the payload it gave before the list form', (_label, config, expected) => {
		const payload = buildRenderPayload({
			storybookConfig: { ...baseConfig, ...config },
			storyIds: ['a--b'],
			source: { downloadURL: 'org-1/2/static-builds/abc.zip', uploadId: 'abc' },
			git,
			buildName: '',
			tunnel: {},
			maxStories: 100,
		});
		expect(JSON.stringify(payload)).toBe(expected);
	});

	test('a globals object gives the same payload as before the list form existed', () => {
		const payload = buildRenderPayload({
			storybookConfig: { ...baseConfig, globals: { theme: 'pic' } },
			storyIds: ['a--b'],
			source: { downloadURL: 'org-1/2/static-builds/abc.zip', uploadId: 'abc' },
			git,
			buildName: '',
			tunnel: {},
			maxStories: 100,
		});
		expect(payload).toEqual({
			downloadURL: 'org-1/2/static-builds/abc.zip',
			uploadId: 'abc',
			projectToken: 'token-123',
			storybookConfig: {
				browsers: ['chrome', 'firefox'],
				resolutions: [{ width: 1920, height: 1080 }, { width: 1280, height: 0 }],
				storyIds: ['a--b'],
				waitForTimeout: 0,
				customViewports: [],
				useOnlyCustomViewports: undefined,
				lazyLoadedStories: [],
				useGlobals: false,
				backgroundTheme: 'light',
				globals: { theme: 'pic' },
			},
			git,
			buildName: '',
			tunnel: {},
			maxStories: 100,
		});
		expect(Object.keys(payload.storybookConfig)).toEqual(['browsers', 'resolutions', 'storyIds', 'waitForTimeout', 'waitForPageRender', 'customViewports', 'useOnlyCustomViewports', 'lazyLoadedStories', 'useGlobals', 'backgroundTheme', 'globals']);
	});

	test('no globals and an empty globals list send neither globals nor globalsList', () => {
		const args = { storyIds: ['a--b'], source: { downloadURL: 'org-1/2/static-builds/abc.zip', uploadId: 'abc' }, git, buildName: '', tunnel: {}, maxStories: 100 };
		const plain = buildRenderPayload({ ...args, storybookConfig: baseConfig });
		expect(Object.keys(plain.storybookConfig)).toEqual(['browsers', 'resolutions', 'storyIds', 'waitForTimeout', 'waitForPageRender', 'customViewports', 'useOnlyCustomViewports', 'lazyLoadedStories', 'useGlobals', 'backgroundTheme']);
		expect(buildRenderPayload({ ...args, storybookConfig: { ...baseConfig, globals: [] } })).toEqual(plain);
	});

	test('a globals list is sent as globalsList, with no globals key and the default background at the top level', () => {
		const args = { storyIds: ['a--b'], source: { downloadURL: 'org-1/2/static-builds/abc.zip', uploadId: 'abc' }, git, buildName: '', tunnel: {}, maxStories: 100 };
		const list = [{}, { suffix: ' [pic]', theme: 'pic' }, { theme: 'pic', backgrounds: { value: 'dark' } }];
		const config = buildRenderPayload({ ...args, storybookConfig: { ...baseConfig, globals: list } }).storybookConfig;
		expect(Object.keys(config)).not.toContain('globals');
		expect(config).toMatchObject({ useGlobals: true, backgroundTheme: 'light' });
		expect(config.globalsList).toEqual([
			{ prefix: '', suffix: '', globals: {}, useGlobals: true },
			{ prefix: '', suffix: ' [pic]', globals: { theme: 'pic' }, useGlobals: false },
			{ prefix: '', suffix: ' [theme=pic, backgrounds.value=dark]', globals: { theme: 'pic', backgrounds: { value: 'dark' } }, useGlobals: false },
		]);
	});

	test.each([
		['backgroundTheme dark', { backgroundTheme: 'dark' }, { useGlobals: true, backgroundTheme: 'dark' }, [true, true]],
		['useGlobals true', { useGlobals: true }, { useGlobals: true, backgroundTheme: 'light' }, [true, true]],
		['an unknown backgroundTheme', { backgroundTheme: 'sepia' }, { useGlobals: false, backgroundTheme: 'sepia' }, [false, false]],
		['neither', {}, { useGlobals: true, backgroundTheme: 'light' }, [true, false]],
	])('globals list with %s: the plain and the themed entry follow the single-set background rule', (_label, extra, top, entryUseGlobals) => {
		const config = buildRenderPayload({
			storybookConfig: { ...baseConfig, ...extra, globals: [{}, { suffix: ' [pic]', theme: 'pic' }] },
			storyIds: ['a--b'],
			source: { downloadURL: 'k', uploadId: 'u' },
			git,
			buildName: '',
			tunnel: {},
			maxStories: 100,
		}).storybookConfig;
		expect(config).toMatchObject(top);
		expect(config.globalsList.map((entry) => entry.useGlobals)).toEqual(entryUseGlobals);
	});

	describe('screenshot names of a globals list', () => {
		const colliding = { 'card--default': 'Card: Default', 'card--default-dark': 'Card: Default [dark]' };
		const list = [{}, { suffix: ' [dark]', theme: 'dark' }];
		let log;
		let savedExitCode;
		beforeEach(() => {
			savedExitCode = process.exitCode;
			log = jest.spyOn(console, 'log').mockImplementation(() => {});
		});
		afterEach(() => {
			process.exitCode = savedExitCode;
			log.mockRestore();
		});

		test.each([
			['no globals', {}],
			['null globals', { globals: null }],
			['a globals object', { globals: { theme: 'dark', suffix: ' [dark]' } }],
			['an empty list', { globals: [] }],
		])('%s is never checked, even when story names would collide', (_label, extra) => {
			expect(globalsListNamesAreDistinct({ ...baseConfig, ...extra }, colliding)).toBe(true);
			expect(log).not.toHaveBeenCalled();
			expect(process.exitCode).toBe(savedExitCode);
		});

		test('a list that gives two stories one name stops the run with the reason', () => {
			expect(globalsListNamesAreDistinct({ ...baseConfig, globals: list }, colliding)).toBe(false);
			expect(log).toHaveBeenCalledWith(expect.stringContaining('[smartui] Error: Invalid config, globals entry 2 gives story "Card: Default" the screenshot name "Card: Default [dark]"'));
			expect(process.exitCode).toBe(1);
		});

		test('a list whose names stay apart passes silently', () => {
			expect(globalsListNamesAreDistinct({ ...baseConfig, globals: list }, { 'card--default': 'Card: Default', 'card--wide': 'Card: Wide' })).toBe(true);
			expect(log).not.toHaveBeenCalled();
		});
	});

	test('url payload has an empty source, screenshotNames and an auto tunnel', () => {
		const payload = buildRenderPayload({
			storybookConfig: baseConfig,
			storyIds: ['a--b'],
			screenshotNames: { 'a--b': 'A: B' },
			source: { downloadURL: '', uploadId: '' },
			git,
			buildName: 'nightly',
			tunnel: { type: 'auto', tunnelName: 'smartui-storybook-tunnel-1234567', user: 'u', key: 'k', baseURL: 'http://localhost:6006/' },
			maxStories: 50,
		});

		expect(payload.downloadURL).toBe('');
		expect(payload.uploadId).toBe('');
		expect(payload.storybookConfig.screenshotNames).toEqual({ 'a--b': 'A: B' });
		expect(payload.tunnel.type).toBe('auto');
		expect(payload.tunnel.baseURL).toBe('http://localhost:6006/');
		expect(payload.buildName).toBe('nightly');
		expect(payload.maxStories).toBe(50);
	});

	test.each([
		[{}, true, 'light'],
		[{ backgroundTheme: 'Dark' }, true, 'dark'],
		[{ backgroundTheme: 'light' }, true, 'light'],
		[{ backgroundTheme: 'dark', useGlobals: true }, true, 'light'],
		[{ backgroundTheme: 'sepia' }, false, 'sepia'],
	])('useGlobals/backgroundTheme for config %j', (extra, useGlobals, backgroundTheme) => {
		const payload = buildRenderPayload({
			storybookConfig: { ...baseConfig, ...extra },
			storyIds: ['a--b'],
			source: { downloadURL: 'k', uploadId: 'u' },
			git,
			buildName: '',
			tunnel: {},
			maxStories: 100,
		});
		expect(payload.storybookConfig.useGlobals).toBe(useGlobals);
		expect(payload.storybookConfig.backgroundTheme).toBe(backgroundTheme);
	});

	test('falls back to viewports and passes lazyLoadedStories through', () => {
		const payload = buildRenderPayload({
			storybookConfig: { browsers: ['safari'], viewports: [[360, 640]], lazyLoadedStories: ['x--y'] },
			storyIds: ['x--y'],
			source: { downloadURL: 'k', uploadId: 'u' },
			git,
			buildName: '',
			tunnel: {},
			maxStories: 100,
		});
		expect(payload.storybookConfig.resolutions).toEqual([{ width: 360, height: 640 }]);
		expect(payload.storybookConfig.lazyLoadedStories).toEqual(['x--y']);
	});

	test('--only-changed sends its summary in storybookConfig, and only then', () => {
		const onlyChanged = { applied: true, captured: 2, total: 9, commit: 'abc1234', reason: '' };
		const args = { storybookConfig: baseConfig, storyIds: ['a--b'], source: { downloadURL: '', uploadId: '' }, git, buildName: '', tunnel: {}, maxStories: 100 };
		expect(buildRenderPayload({ ...args, onlyChanged }).storybookConfig.onlyChanged).toEqual(onlyChanged);
		expect(Object.keys(buildRenderPayload(args).storybookConfig)).not.toContain('onlyChanged');
	});

	test('--only-changed sends the skipped stories to carry forward, and only when there are some', () => {
		const args = { storybookConfig: baseConfig, storyIds: ['a--b'], source: { downloadURL: '', uploadId: '' }, git, buildName: '', tunnel: {}, maxStories: 100 };
		expect(buildRenderPayload({ ...args, carryForward: ['c--d', 'e--f'] }).storybookConfig.carryForward).toEqual(['c--d', 'e--f']);
		expect(Object.keys(buildRenderPayload({ ...args, carryForward: [] }).storybookConfig)).not.toContain('carryForward');
		expect(Object.keys(buildRenderPayload(args).storybookConfig)).not.toContain('carryForward');
	});
});
