const { ValidationError, validateConfigBrowsers, validateConfigResolutions, validateWaitForPageRender, validateGlobals } = require('./../commands/utils/validate');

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