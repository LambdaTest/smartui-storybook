const { ValidationError, validateConfigBrowsers, validateConfigResolutions, validateWaitForPageRender, validateGlobals, resolveGlobalsList, validateGlobalsListNames } = require('./../commands/utils/validate');

describe('validate config', () => {
	describe('validate waitForPageRender', () => {
		test.each([
			[{}, 0],
			[{ waitForPageRender: 90000 }, 90000],
			[{ waitForPageRender: 300000 }, 300000],
			[{ waitForPageRender: 0 }, 0],
			[{ waitForPageRender: -5 }, 0],
			[{ waitForPageRender: 300001 }, 0],
			[{ waitForPageRender: '90000' }, 0],
			[{ waitForPageRender: 2500.5 }, 0],
		])('%j -> %d', (config, expected) => {
			const log = jest.spyOn(console, 'log').mockImplementation(() => {});
			expect(validateWaitForPageRender(config).waitForPageRender).toBe(expected);
			log.mockRestore();
		});
	});

	describe('validate globals', () => {
		test.each([
			[undefined],
			[null],
			[{}],
			[{ theme: 'brandBlue' }],
			[{ theme: 'dark', locale: 'en-GB', density: 2, rtl: false }],
			[{ backgrounds: { value: 'dark', grid: false } }],
			[{ 'my-global_name1': 'Dark Mode' }],
		])('accepts %j', (globals) => {
			expect(() => validateGlobals(globals)).not.toThrow();
		});

		test.each([
			['a string', 'dark'],
			['an array', ['dark']],
			['a name with a space', { 'my theme': 'dark' }],
			['a name with a semicolon', { 'theme;x': 'dark' }],
			['a name with a dot', { 'backgrounds.value': 'dark' }],
			['text with a dot', { locale: 'en.US' }],
			['text with url characters', { theme: 'a&id=x' }],
			['empty text', { theme: '' }],
			['a null value', { theme: null }],
			['an array value', { theme: ['dark'] }],
			['a string over 200 characters', { theme: 'x'.repeat(201) }],
			['two levels of nesting', { backgrounds: { value: { deep: 1 } } }],
			['more than 20 entries', Object.fromEntries(Array.from({ length: 21 }, (_, i) => [`g${i}`, 'x']))],
		])('rejects %s', (_label, globals) => {
			expect(() => validateGlobals(globals)).toThrow(ValidationError);
		});
	});

	describe('validate globals list', () => {
		test('resolves prefix, suffix and globals of each entry', () => {
			expect(resolveGlobalsList([
				{},
				{ suffix: ' [pic]', theme: 'pic' },
				{ prefix: 'fr: ', locale: 'fr', density: 2, rtl: true },
				{ suffix: ' (plain copy)' },
			])).toEqual([
				{ prefix: '', suffix: '', globals: {} },
				{ prefix: '', suffix: ' [pic]', globals: { theme: 'pic' } },
				{ prefix: 'fr: ', suffix: '', globals: { locale: 'fr', density: 2, rtl: true } },
				{ prefix: '', suffix: ' (plain copy)', globals: {} },
			]);
		});

		test('an entry without prefix and suffix gets a suffix made from its globals', () => {
			expect(resolveGlobalsList([
				{ theme: 'pic' },
				{ theme: 'pic', backgrounds: { value: 'dark', grid: false } },
				{ suffix: null, prefix: null, density: 2 },
			])).toEqual([
				{ prefix: '', suffix: ' [theme=pic]', globals: { theme: 'pic' } },
				{ prefix: '', suffix: ' [theme=pic, backgrounds.value=dark, backgrounds.grid=false]', globals: { theme: 'pic', backgrounds: { value: 'dark', grid: false } } },
				{ prefix: '', suffix: ' [density=2]', globals: { density: 2 } },
			]);
		});

		test('an explicit empty prefix or suffix opts out of the generated suffix', () => {
			expect(resolveGlobalsList([{ suffix: '', theme: 'dark' }])).toEqual([{ prefix: '', suffix: '', globals: { theme: 'dark' } }]);
			expect(resolveGlobalsList([{ prefix: '', theme: 'dark' }])).toEqual([{ prefix: '', suffix: '', globals: { theme: 'dark' } }]);
		});

		test('globals that give nothing to name the entry by get no generated suffix', () => {
			expect(resolveGlobalsList([{ backgrounds: {} }])).toEqual([{ prefix: '', suffix: '', globals: { backgrounds: {} } }]);
		});

		test('prefix and suffix accept every allowed character', () => {
			expect(resolveGlobalsList([{ prefix: 'A_b-1 ', suffix: ' [a=b,c.d+e:f#g@h]()', theme: 'pic' }])).toEqual([
				{ prefix: 'A_b-1 ', suffix: ' [a=b,c.d+e:f#g@h]()', globals: { theme: 'pic' } },
			]);
			expect(resolveGlobalsList([{ suffix: 'x'.repeat(60) }])[0].suffix).toHaveLength(60);
		});

		test('an empty list is treated as not set', () => {
			expect(resolveGlobalsList([])).toEqual([]);
			expect(() => validateGlobals([])).not.toThrow();
		});

		test('validateGlobals accepts a valid list', () => {
			expect(() => validateGlobals([{}, { suffix: ' [pic]', theme: 'pic' }, { theme: 'dark' }])).not.toThrow();
			expect(() => validateGlobals(Array.from({ length: 10 }, (_, i) => ({ suffix: ` [${i}]` })))).not.toThrow();
		});

		test.each([
			['two plain entries', [{}, {}], 'entries 1 and 2 give the same screenshot name'],
			['the same prefix and suffix twice', [{ suffix: ' [a]', theme: 'x' }, {}, { suffix: ' [a]', theme: 'y' }], 'entries 1 and 3 give the same screenshot name'],
			['two entries with the same generated suffix', [{ theme: 'pic' }, { theme: 'pic' }], 'entries 1 and 2 give the same screenshot name'],
			['a generated suffix equal to a written one', [{ suffix: ' [theme=pic]', theme: 'dark' }, { theme: 'pic' }], 'entries 1 and 2 give the same screenshot name'],
			['a suffix of only spaces next to the plain entry', [{}, { suffix: ' ', theme: 'dark' }], 'entries 1 and 2 give the same screenshot name'],
			['suffixes that differ only in case', [{ suffix: ' [Dark]', theme: 'dark' }, { suffix: ' [dark]', theme: 'night' }], 'entries 1 and 2 give the same screenshot name'],
			['prefixes that differ only in leading spaces', [{ prefix: ' fr ', locale: 'fr' }, { prefix: 'FR ', locale: 'fr-CA' }], 'entries 1 and 2 give the same screenshot name'],
			['an opted-out entry next to the plain entry', [{}, { suffix: '', theme: 'dark' }], 'entries 1 and 2 give the same screenshot name'],
			['more than 10 entries', Array.from({ length: 11 }, (_, i) => ({ suffix: ` [${i}]` })), 'at most 10 entries'],
			['an entry that is text', [{}, 'pic'], 'globals entry 2 must be an object'],
			['an entry that is null', [null], 'globals entry 1 must be an object'],
			['an entry that is a list', [[{ theme: 'pic' }]], 'globals entry 1 must be an object'],
			['a suffix with a slash', [{ suffix: ' a/b', theme: 'pic' }], 'globals entry 1: invalid suffix'],
			['a prefix with a quote', [{ prefix: '"x" ', theme: 'pic' }], 'globals entry 1: invalid prefix'],
			['a suffix over 60 characters', [{ suffix: 'x'.repeat(61), theme: 'pic' }], 'globals entry 1: invalid suffix'],
			['a suffix that is a number', [{ suffix: 5, theme: 'pic' }], 'globals entry 1: "suffix" must be text; "prefix" and "suffix" are reserved in a list entry'],
			['a prefix that is an object', [{ prefix: { value: 'x' }, theme: 'pic' }], 'globals entry 1: "prefix" must be text; "prefix" and "suffix" are reserved in a list entry'],
			['a generated suffix over 60 characters', [{ alpha: 'x'.repeat(30), beta: 'y'.repeat(30) }], 'set "suffix" for this entry'],
			['an invalid global name in an entry', [{}, { suffix: ' [x]', 'my theme': 'dark' }], 'globals entry 2: invalid globals name "my theme"'],
			['an invalid global value in an entry', [{ suffix: ' [x]', locale: 'en.US' }], 'globals entry 1: invalid globals value for "locale"'],
			['more than 20 globals in an entry', [{ suffix: ' [x]', ...Object.fromEntries(Array.from({ length: 21 }, (_, i) => [`g${i}`, 'x'])) }], 'globals entry 1: globals can have at most 20 entries'],
		])('rejects %s', (_label, list, message) => {
			expect(() => validateGlobals(list)).toThrow(ValidationError);
			expect(() => validateGlobals(list)).toThrow(message);
		});
	});

	describe('validate globals list names against the stories', () => {
		const entries = resolveGlobalsList([{}, { suffix: ' [dark]', theme: 'dark' }]);

		test('rejects a suffix that turns one story into another story\'s name', () => {
			const names = { 'card--default': 'Card: Default', 'card--default-dark': 'Card: Default [dark]' };
			expect(() => validateGlobalsListNames(entries, names)).toThrow(ValidationError);
			expect(() => validateGlobalsListNames(entries, names)).toThrow('globals entry 2 gives story "Card: Default" the screenshot name "Card: Default [dark]", which story "Card: Default [dark]" already has under entry 1; change the "prefix" or "suffix" of entry 2');
		});

		test('compares names trimmed and without case, whatever the story order', () => {
			const names = { 'card--default-dark': 'card: default [DARK] ', 'card--default': 'Card: Default' };
			expect(() => validateGlobalsListNames(entries, names)).toThrow('globals entry 2 gives story "Card: Default" the screenshot name "Card: Default [dark]", which story "card: default [DARK] " already has under entry 1');
			expect(() => validateGlobalsListNames(entries, { a: 'Card: Default [dark]', b: 'Card: Default' })).toThrow('globals entry 2 gives story "Card: Default"');
		});

		test('rejects a prefix and a suffix that meet on one name', () => {
			const both = resolveGlobalsList([{ prefix: 'x', theme: 'a' }, { suffix: 'x', theme: 'b' }]);
			expect(() => validateGlobalsListNames(both, { s: 'x' })).toThrow('globals entry 2 gives story "x" the screenshot name "xx"');
		});

		test('accepts stories whose decorated names stay apart', () => {
			const names = { 'card--default': 'Card: Default', 'card--wide': 'Card: Wide', 'button--primary': 'Button: Primary' };
			expect(() => validateGlobalsListNames(entries, names)).not.toThrow();
			expect(() => validateGlobalsListNames(entries, {})).not.toThrow();
			expect(() => validateGlobalsListNames(entries, undefined)).not.toThrow();
		});

		test('two stories that already share a name are not a list problem', () => {
			expect(() => validateGlobalsListNames(entries, { a: 'Card: Default', b: 'card: default' })).not.toThrow();
		});
	});

	describe('validate config browsers', () => {
		test('should throw a ValidationError for invalid browser', () => {
			expect(() => validateConfigBrowsers(['msedge'])).toThrow(ValidationError);
		});
		
		test('should throw a ValidationError for duplicate browsers', () => {
			expect(() => validateConfigBrowsers(['firefox', 'firefox'])).toThrow(ValidationError);
		});
	  
		test('should throw a ValidationError for empty browsers', () => {
			expect(() => validateConfigBrowsers([])).toThrow(ValidationError);
		});
	  
		test('should not throw a ValidateError for valid browsers', () => {
			expect(() => validateConfigBrowsers(['chrome', 'firefox', 'safari', 'edge'])).not.toThrow();
		});
	});

	describe('validate config resolutions', () => {
		test('should throw a ValidationError for empty resolutions', () => {
			expect(() => validateConfigResolutions([])).toThrow(ValidationError);
		});

		test('should throw a ValidationError for non-array resolutions', () => {
			expect(() => validateConfigResolutions('sdf')).toThrow(ValidationError);
		});

		test('should throw a ValidationError for exceeding limit for resolutions', () => {
			expect(() => validateConfigResolutions([[],[],[],[],[],[]])).toThrow(ValidationError);
		});

		test('should throw a ValidationError for exceeding limit for resolutions', () => {
			expect(() => validateConfigResolutions([[],[],[],[],[],[]])).toThrow(ValidationError);
		});

		test('should throw a ValidationError for invalid width', () => {
			expect(() => validateConfigResolutions([[1]])).toThrow(ValidationError);
		});

		test('should return modified resolutions array for empty height', () => {
			expect(validateConfigResolutions([[1280], [1920]])).toEqual([[1280,0], [1920, 0]]);
		});

		test('should return resolutions array for valid resolutions', () => {
			expect(validateConfigResolutions([[1280, 720], [1920, 1080], [365]])).toEqual([[1280,720], [1920, 1080], [365, 0]]);
		});
	});
});