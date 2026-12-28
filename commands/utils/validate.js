const { httpClient } = require('./httpClient');
var { constants } = require('./constants');
const fs = require('fs');
const { getLastCommit } = require('./git');

const MAX_RESOLUTIONS = 5
const MIN_RESOLUTION_WIDTH = 320
const MIN_RESOLUTION_HEIGHT = 320
const MAX_RESOLUTION_WIDTH = 7680
const MAX_RESOLUTION_HEIGHT = 7680

class ValidationError extends Error {
    constructor(message) {
        super(message);
        this.name = 'ValidationError';
    }
}

function validateProjectToken(options) {
    if (process.env.PROJECT_TOKEN) {
        return httpClient.get(constants[options.env].AUTH_URL, {
            headers: {
                projectToken: process.env.PROJECT_TOKEN
            }
        })
            .then(function (response) {
                // A wrong token gets HTTP 200 with status "failure"
                if (String(response && response.data && response.data.status).toLowerCase() !== 'success') {
                    console.log('[smartui] Error: Invalid Project Token');
                    process.exit(constants.ERROR_CATCHALL);
                }
                console.log('[smartui] Project Token Validated');
            })
            .catch(function (error) {
                if (error.response) {
                    console.log('[smartui] Error: Invalid Project Token');
                } else if (error.request) {
                    const errorMsg = error.code ? `${error.code}${error.message ? ' - ' + error.message : ''}` : (error.message || 'Unknown error');
                    console.log('[smartui] Project Token not validated. Error: ', errorMsg);
                } else {
                    const errorMsg = error.code ? `${error.code}${error.message ? ' - ' + error.message : ''}` : (error.message || 'Unknown error');
                    console.log('[smartui] Project Token not validated. Error: ', errorMsg);
                }
                process.exit(constants.ERROR_CATCHALL);
            });
    }
    else {
        console.log('[smartui] Error: No PROJECT_TOKEN set');
        process.exit(constants.ERROR_CATCHALL);
    }
};

function validateStorybookUrl(url) {
    let aboutUrl;
    try {
        aboutUrl = new URL('?path=/settings/about', url).href;
    } catch (error) {
        console.log('[smartui] Error: ', error.message)
        process.exit(constants.ERROR_CATCHALL);
    }
    return httpClient.get(aboutUrl)
        .then(function (response) {
            console.log('[smartui] Connection to storybook established');
        })
        .catch(function (error) {
            if (error.response) {
                console.log('[smartui] Connection to storybook not established. Error: ', error.message);
            } else if (error.request) {
                console.log('[smartui] Connection to storybook not established. Error: ', error.message);
            } else {
                console.log('[smartui] Connection to storybook not established. Error: ', error.message);
            }
            process.exit(constants.ERROR_CATCHALL);
        });
};

async function validateStorybookDir(dir) {
    // verify the directory exists
    if (!fs.existsSync(dir)) {
        console.log(`[smartui] Error: No directory found: ${dir}`);
        process.exit(constants.ERROR_CATCHALL);
    }
    // Verify project.json and stories.json exist to confirm it's a storybook-static dir
    if (!fs.existsSync(dir + '/index.html')) {
        console.log(`[smartui] Given directory is not a storybook static directory. Error: No index.html found`);
        process.exit(constants.ERROR_CATCHALL);
    }
    if (!fs.existsSync(dir + '/stories.json') && !fs.existsSync(dir + '/index.json')) {
        console.log(`[smartui] Given directory is not a storybook static directory. Error: stories.json or index.json not found`);
        process.exit(constants.ERROR_CATCHALL);
    }

};

async function validateLatestBuild(options) {
    let commit = await getLastCommit();
    return httpClient.get(new URL(constants[options.env].SB_BUILD_VALIDATE_PATH, constants[options.env].BASE_URL).href, {
        headers: {
            projectToken: process.env.PROJECT_TOKEN
        },
        params: {
            branch: commit.branch,
            commitId: commit.shortHash
        }
    })
        .then(function (response) {
            if (response.data.status === 'Failure') {
                console.log(`[smartui] Build with commit '${commit.shortHash}' on branch '${commit.branch}' already exists.`);
                console.log('[smartui] Use option --force-rebuild to forcefully push a new build.');
                process.exit(constants.ERROR_BUILD_ALREADY_EXISTS);
            }
        })
        .catch(function (error) {
            // TODO: Add retries
            console.log('[smartui] Cannot fetch latest build of the project. Error: ', error.message);
            process.exit(constants.ERROR_CATCHALL);
        });
}

// the build the next build will compare against, { buildId, commitId, branch }, or null when there is none or it cannot be read
async function fetchBaselineBuild(options, commit) {
    try {
        const response = await httpClient.get(new URL(constants[options.env].SB_BUILD_VALIDATE_PATH, constants[options.env].BASE_URL).href, {
            headers: {
                projectToken: process.env.PROJECT_TOKEN
            },
            params: {
                branch: commit.branch,
                commitId: commit.shortHash,
                baseline: 'true'
            }
        });
        return (response.data && response.data.baseline) || null;
    } catch (error) {
        console.log(`[smartui] --only-changed: cannot read the project's baseline build: ${error.message}`);
        return null;
    }
}

function validateConfig(configFile) {
    // Verify config file exists
    if (!fs.existsSync(configFile)) {
        console.log(`[smartui] Error: Config file ${configFile} not found.`);
        process.exit(constants.ERROR_CATCHALL);
    }

    // Parse JSON
    let storybookConfig;
    try {
        storybookConfig = JSON.parse(fs.readFileSync(configFile)).storybook;
    } catch (error) {
        console.log('[smartui] Error: ', error.message);
        process.exit(constants.ERROR_CATCHALL);
    }

    try {
        validateConfigBrowsers(storybookConfig.browsers);
        let resolutions = storybookConfig.resolutions || storybookConfig.viewports
        if (resolutions) {
            storybookConfig.resolutions = validateConfigResolutions(resolutions);
        }
        storybookConfig.viewports = storybookConfig.resolutions;
        let customViewports = storybookConfig.customViewports;
        if (customViewports && customViewports.length > 0) {
            validateCustomViewPorts(storybookConfig.customViewports)
        }
        if (!resolutions && (!customViewports || customViewports.length === 0)) {
            console.log('[smartui] Error: No resolutions or customViewports found in config file');
            process.exit(constants.ERROR_CATCHALL);
        }
        validateGlobals(storybookConfig.globals);
    } catch (error) {
        console.log(`[smartui] Error: Invalid config, ${error.message}`);
        process.exit(constants.ERROR_CATCHALL);
    }

    // Sanity check waitForTimeout
    if (!Object.hasOwn(storybookConfig, 'waitForTimeout')) {
        storybookConfig.waitForTimeout = 0;
    } else if (storybookConfig.waitForTimeout <= 0 || storybookConfig.waitForTimeout > 300000) {
        console.log('[smartui] Warning: Invalid config, value of waitForTimeout must be > 0 and <= 300000');
        console.log('[smartui] If you do not wish to include waitForTimeout parameter, remove it from the config file.');
        storybookConfig.waitForTimeout = 0;
    }
    validateWaitForPageRender(storybookConfig);

    return storybookConfig
}

const MAX_GLOBALS = 20;
const GLOBAL_NAME = /^[A-Za-z0-9_-]{1,64}$/;
// globals travel in the story URL, where Storybook accepts only these characters in a plain value
const GLOBAL_TEXT = /^[A-Za-z0-9 _-]{1,200}$/;

function isGlobalPrimitive(value) {
    if (typeof value === 'string') return GLOBAL_TEXT.test(value);
    if (typeof value === 'number') return Number.isFinite(value);
    return typeof value === 'boolean';
}

// a wrong globals value would silently render the wrong theme, so an invalid one stops the build
function validateGlobals(globals) {
    // null is treated as not set, so a config that already carries an empty key keeps working
    if (globals === undefined || globals === null) return;
    if (Array.isArray(globals)) {
        resolveGlobalsList(globals);
        return;
    }
    if (typeof globals !== 'object') {
        throw new ValidationError('globals must be an object or a list of entries, for example { "theme": "dark" } or [{}, { "suffix": " [dark]", "theme": "dark" }]');
    }
    validateGlobalsSet(globals);
}

function validateGlobalsSet(globals) {
    const names = Object.keys(globals);
    if (names.length > MAX_GLOBALS) {
        throw new ValidationError(`globals can have at most ${MAX_GLOBALS} entries`);
    }
    for (const name of names) {
        if (!GLOBAL_NAME.test(name)) {
            throw new ValidationError(`invalid globals name "${name}"; use letters, digits, "_" or "-"`);
        }
        const value = globals[name];
        if (isGlobalPrimitive(value)) continue;
        // one level of nesting covers globals such as backgrounds: { value: "dark", grid: false }
        const nested = value !== null && typeof value === 'object' && !Array.isArray(value);
        if (!nested || Object.keys(value).length > MAX_GLOBALS || !Object.entries(value).every(([key, inner]) => GLOBAL_NAME.test(key) && isGlobalPrimitive(inner))) {
            throw new ValidationError(`invalid globals value for "${name}"; use text of letters, digits, spaces, "_" or "-" (max 200 characters), a number, a boolean, or an object of those`);
        }
    }
}

const MAX_GLOBALS_ENTRIES = 10;
const GLOBALS_AFFIX_MAX_LENGTH = 60;
const GLOBALS_AFFIX = new RegExp(`^[A-Za-z0-9 _\\-\\[\\]()=,.+:#@]{0,${GLOBALS_AFFIX_MAX_LENGTH}}$`);

function generatedGlobalsSuffix(globals) {
    const pairs = [];
    for (const [name, value] of Object.entries(globals)) {
        if (value !== null && typeof value === 'object') {
            for (const [key, inner] of Object.entries(value)) pairs.push(`${name}.${key}=${inner}`);
        } else {
            pairs.push(`${name}=${value}`);
        }
    }
    return pairs.length ? ` [${pairs.join(', ')}]` : '';
}

function resolveGlobalsList(list) {
    if (list.length > MAX_GLOBALS_ENTRIES) {
        throw new ValidationError(`globals can list at most ${MAX_GLOBALS_ENTRIES} entries`);
    }
    const entries = [];
    const seen = new Map();
    list.forEach((entry, index) => {
        const label = `globals entry ${index + 1}`;
        if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) {
            throw new ValidationError(`${label} must be an object, for example { "suffix": " [dark]", "theme": "dark" }`);
        }
        const { prefix: rawPrefix, suffix: rawSuffix, ...globals } = entry;
        const affixes = {};
        for (const [key, raw] of [['prefix', rawPrefix], ['suffix', rawSuffix]]) {
            const value = raw === undefined || raw === null ? '' : raw;
            if (typeof value !== 'string') {
                throw new ValidationError(`${label}: "${key}" must be text; "prefix" and "suffix" are reserved in a list entry for naming the screenshots, so a global with that name cannot be set there`);
            }
            if (!GLOBALS_AFFIX.test(value)) {
                throw new ValidationError(`${label}: invalid ${key}; use up to ${GLOBALS_AFFIX_MAX_LENGTH} letters, digits, spaces or [ ] ( ) _ - = , . + : # @`);
            }
            affixes[key] = value;
        }
        try {
            validateGlobalsSet(globals);
        } catch (error) {
            throw new ValidationError(`${label}: ${error.message}`);
        }
        let { prefix, suffix } = affixes;
        // an entry that sets neither key still needs its own screenshot name; an explicit empty one is the user's choice
        if ((rawPrefix === undefined || rawPrefix === null) && (rawSuffix === undefined || rawSuffix === null)) {
            suffix = generatedGlobalsSuffix(globals);
            if (suffix.length > GLOBALS_AFFIX_MAX_LENGTH) {
                throw new ValidationError(`${label}: the suffix generated from its globals is longer than ${GLOBALS_AFFIX_MAX_LENGTH} characters; set "suffix" for this entry`);
            }
        }
        // baselines are matched on the trimmed, case-insensitive name, so names that differ only that way would share one
        const name = `${prefix.trimStart().toLowerCase()}\u0000${suffix.trimEnd().toLowerCase()}`;
        if (seen.has(name)) {
            throw new ValidationError(`globals entries ${seen.get(name)} and ${index + 1} give the same screenshot name; set a different "prefix" or "suffix" on one of them`);
        }
        seen.set(name, index + 1);
        entries.push({ prefix, suffix, globals });
    });
    return entries;
}

// two stories with one screenshot name would share a baseline, so a list whose prefix or suffix causes that stops the build
function validateGlobalsListNames(entries, screenshotNames) {
    const taken = new Map();
    for (const storyName of Object.values(screenshotNames || {})) {
        entries.forEach(({ prefix, suffix }, index) => {
            const current = { storyName, index, name: `${prefix}${storyName}${suffix}`.trim(), named: prefix !== '' || suffix !== '' };
            const key = current.name.toLowerCase();
            const other = taken.get(key);
            // the same entry on two stories only repeats a name the stories already share without a list
            if (!other) {
                taken.set(key, current);
            } else if (other.index !== index) {
                const [cause, kept] = current.named || !other.named ? [current, other] : [other, current];
                throw new ValidationError(`globals entry ${cause.index + 1} gives story "${cause.storyName}" the screenshot name "${cause.name}", which story "${kept.storyName}" already has under entry ${kept.index + 1}; change the "prefix" or "suffix" of entry ${cause.index + 1}`);
            }
        });
    }
}

// waitForPageRender caps how long the renderer waits for one story to render; 0 leaves the renderer's default
function validateWaitForPageRender(storybookConfig) {
    if (!Object.hasOwn(storybookConfig, 'waitForPageRender')) {
        storybookConfig.waitForPageRender = 0;
    } else if (!Number.isInteger(storybookConfig.waitForPageRender) || storybookConfig.waitForPageRender <= 0 || storybookConfig.waitForPageRender > 300000) {
        console.log('[smartui] Warning: Invalid config, value of waitForPageRender must be a whole number > 0 and <= 300000');
        console.log('[smartui] If you do not wish to include waitForPageRender parameter, remove it from the config file.');
        storybookConfig.waitForPageRender = 0;
    }
    return storybookConfig;
}

function validateTunnel(configFile) {
    // Verify config file exists
    if (!fs.existsSync(configFile)) {
        console.log(`[smartui] Error: Config file ${configFile} not found.`);
        process.exit(constants.ERROR_CATCHALL);
    }

    let tunnelConfig;
    try {
        let config = JSON.parse(fs.readFileSync(configFile));
        tunnelConfig = config.tunnel || {};
        if (tunnelConfig && tunnelConfig.type && tunnelConfig.type != "manual")  {
            throw new ValidationError('Invalid tunnel type. Accepted type is `manual` only');
        }
    } catch (error) {
        console.log('[smartui] Error: ', error.message);
        process.exit(constants.ERROR_CATCHALL);
    }

    return tunnelConfig
}

function validateConfigBrowsers(browsers) {
    if (browsers.length == 0) {
        throw new ValidationError('empty browsers list.');
    }
    const set = new Set();
    for (let element of browsers) {
        if (!constants.VALID_BROWSERS.includes(element.toLowerCase()) || set.has(element)) {
            throw new ValidationError(`invalid or duplicate value for browser. Accepted browsers are ${constants.VALID_BROWSERS.join(',')}`);
        }
        set.add(element);
    };
}

function validateConfigResolutions(resolutions) {
    if (!Array.isArray(resolutions)) {
        throw new ValidationError('Invalid viewports config. Please add atleast one viewport.');
    }
    if (resolutions.length == 0) {
        throw new ValidationError('Empty viewports list in config.');
    }
    if (resolutions.length > 5) {
        throw new ValidationError(`max resolutions: ${MAX_RESOLUTIONS}`);
    }
    let res = [];
    resolutions.forEach(element => {
        if (!Array.isArray(element) || element.length == 0 || element.length > 2) {
            throw new ValidationError('Invalid elements in viewports config.');
        }
        let width = element[0];
        let height = element[1];
        if (typeof width != 'number') {
            width = Number(width);
        }
        if (typeof height != 'number') {
            height = Number(height);
        }
        if (width && width < MIN_RESOLUTION_WIDTH || width > MAX_RESOLUTION_WIDTH) {
            throw new ValidationError(`width must be > ${MIN_RESOLUTION_WIDTH}, < ${MAX_RESOLUTION_WIDTH}`);
        }
        if (height && (height < MIN_RESOLUTION_HEIGHT|| height > MAX_RESOLUTION_HEIGHT)) {
            throw new ValidationError(`height must be > ${MIN_RESOLUTION_HEIGHT}, < ${MAX_RESOLUTION_HEIGHT}`);
        }
        res.push([width, height || 0]);
    });

    return res
}


function validateCustomViewPorts(customViewports) {
    if (!Array.isArray(customViewports)) {
        return
    }
    if (customViewports && customViewports.length == 0) {
        return
    }
    customViewports.forEach(element => {
        if (element.stories && element.stories.length !== 0 && element.exclude && element.exclude.length !== 0) {
            throw new ValidationError('Cannot specify both stories and excludeStories in customViewports');
        }
        if (element.styles) {
            if (!element.styles?.width) {
                throw new ValidationError('Missing width in styles. please check the config file');
            }
            let width = element.styles.width;
            let height = element.styles.height;
            if (width && typeof width != 'number') {
                width = Number(width);
            }
            if (height && typeof height != 'number') {
                height = Number(height);
            }
            if (width && width < MIN_RESOLUTION_WIDTH || width > MAX_RESOLUTION_WIDTH) {
                throw new ValidationError(`customViewports.styles width must be > ${MIN_RESOLUTION_WIDTH}, < ${MAX_RESOLUTION_WIDTH}`);
            }
            if (height && (height < MIN_RESOLUTION_HEIGHT || height > MAX_RESOLUTION_HEIGHT)) {
                throw new ValidationError(`customViewports.styles height must be > ${MIN_RESOLUTION_HEIGHT}, < ${MAX_RESOLUTION_HEIGHT}`);
            }
            element.styles.width = width;
            element.styles.height = height;
        } else {
            if (!element.waitForTimeout) {
                throw new ValidationError('Missing styles and waitForTimeout. Specify either of them. please check the config file');
            }
        }

    });
    return
}

// LambdaTest credentials for the tunnel: command options first, then the environment.
function pickCredentials(options = {}, env = process.env) {
    const user = options.userName || env.LT_USERNAME;
    const key = options.accessKey || env.LT_ACCESS_KEY;
    if (!user || !key) {
        return null;
    }
    return { user, key };
}

function resolveTunnelCredentials(options) {
    const credentials = pickCredentials(options, process.env);
    if (!credentials) {
        const error = {
            "error": "MISSING_LT_CREDENTIALS",
            "message": "A Storybook URL is rendered through a LambdaTest tunnel and needs your LambdaTest credentials. Pass --userName and --accessKey, or set LT_USERNAME and LT_ACCESS_KEY."
        };
        console.log(JSON.stringify(error, null, 2));
        process.exit(1);
    }
    return credentials;
}

const URL_SCHEME_PATTERN = /^https?:\/\//i;
// Scheme-less inputs that can only be a running Storybook: a loopback host, a *.localhost
// name, or any host:port, each with an optional path.
const SCHEMELESS_HOST_PATTERN = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]|[\w.-]+\.localhost|[\w.-]+:\d+)(:\d+)?(\/.*)?$/i;

// Decides whether the positional argument is a Storybook URL or a static build directory.
// An existing path always wins, so a folder that happens to be called `localhost` still works.
function isStorybookUrl(serve) {
    if (typeof serve !== 'string' || serve === '') {
        return false;
    }
    if (URL_SCHEME_PATTERN.test(serve)) {
        return true;
    }
    if (fs.existsSync(serve)) {
        return false;
    }
    return SCHEMELESS_HOST_PATTERN.test(serve);
}

const ANY_SCHEME_PATTERN = /^[a-z][a-z0-9+.-]*:\/\//i;

// Adds http:// to a scheme-less input; any explicit scheme is left for the protocol check.
function withUrlScheme(serve) {
    return ANY_SCHEME_PATTERN.test(serve) ? serve : `http://${serve}`;
}

// Canonical form of the Storybook URL sent to the renderer: http(s) only, no query or
// fragment, and a trailing slash so that `new URL('iframe.html', baseURL)` resolves
// inside the Storybook path instead of replacing its last segment.
function normalizeStorybookUrl(serve) {
    let url;
    try {
        url = new URL(withUrlScheme(serve));
    } catch (error) {
        throw new ValidationError(`Invalid Storybook URL: ${serve}`);
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        throw new ValidationError('Storybook URL must start with http:// or https://');
    }
    url.search = '';
    url.hash = '';
    let segments = url.pathname.split('/');
    let last = segments[segments.length - 1];
    if (last && last.includes('.')) {
        // A file such as iframe.html or index.html was given; use its directory.
        segments[segments.length - 1] = '';
        url.pathname = segments.join('/');
    }
    if (!url.pathname.endsWith('/')) {
        url.pathname = url.pathname + '/';
    }
    return url.href;
}

module.exports = {
    ValidationError,
    validateProjectToken,
    validateStorybookUrl,
    validateStorybookDir,
    validateLatestBuild,
    fetchBaselineBuild,
    validateConfig,
    validateConfigBrowsers,
    validateConfigResolutions,
    validateWaitForPageRender,
    validateGlobals,
    resolveGlobalsList,
    validateGlobalsListNames,
    validateCustomViewPorts,
    validateTunnel,
    pickCredentials,
    resolveTunnelCredentials,
    isStorybookUrl,
    normalizeStorybookUrl,
};
