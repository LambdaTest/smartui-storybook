# Run SmartUI Storybook Tests on TestMu AI (Formerly LambdaTest)



<p align="center">

  <a href="https://www.testmuai.com/"><img src="https://img.shields.io/badge/MADE%20BY%20TestMu%20AI-000000.svg?style=for-the-badge&labelColor=000" alt="Made by TestMu AI"></a>

  <a href="https://www.npmjs.com/package/@lambdatest/smartui-storybook"><img src="https://img.shields.io/npm/v/@lambdatest/smartui-storybook.svg?style=for-the-badge&labelColor=000000" alt="npm version"></a>

  <a href="https://community.testmuai.com/"><img src="https://img.shields.io/badge/Join%20the%20community-blueviolet.svg?style=for-the-badge&labelColor=000000" alt="Community"></a>

</p>



## Getting Started



[TestMu AI](https://www.testmuai.com/) (Formerly LambdaTest) is the world's first full-stack AI Agentic Quality Engineering platform that empowers teams to test intelligently, smarter, and ship faster. Built for scale, it offers a full-stack testing cloud with 10K+ real devices and 3,000+ browsers. With AI-native test management, MCP servers, and agent-based automation, TestMu AI supports Selenium, Appium, Playwright, and all major frameworks. 



With TestMu AI (Formerly LambdaTest), you can run SmartUI visual regression tests for Storybook components across real browsers and operating systems using the `@lambdatest/smartui-storybook` CLI.



- [Sign up on TestMu AI](https://www.testmuai.com/register/) (Formerly LambdaTest).

- Follow the [SmartUI with Storybook](https://www.testmuai.com/support/docs/smart-ui-storybook/?utm_source=github&utm_medium=referral) for the full setup walkthrough.



### Prerequisites



1. Basic understanding of Storybook.

2. Node.js version higher than `14.15.0`. See Node.js releases.

3. Storybook version higher than `6.4.0`. See Storybook releases.

4. A TestMu AI account — sign up here and log into TestMu AI SmartUI.



### Setup



Clone the repository:



```bash

git clone https://github.com/LambdaTest/smartui-storybook

cd smartui-storybook

```



Install the SmartUI Storybook CLI globally:



```bash

npm install @lambdatest/smartui-storybook -g

```



Add the following to your `.storybook/main.js`:



```javascript

module.exports = {

  features: {

    buildStoriesJson: true,

  },

};

```



Create a SmartUI project at the Projects page, then set your project token:



- For Linux/macOS:



```bash

export PROJECT_TOKEN="123456#1234abcd-****-****-****-************"

```



- For Windows:



```bash

set PROJECT_TOKEN="123456#1234abcd-****-****-****-************"

```



Generate the SmartUI configuration file:



```bash

smartui config create .smartui.json

```



### Run tests



Execute visual regression tests on your Storybook components:



```bash

smartui storybook http://localhost:6006 --config .smartui.json

```



When given a URL, the CLI renders the running Storybook directly from that URL. It starts a [TestMu AI tunnel](https://www.lambdatest.com/support/docs/testing-locally-hosted-pages/) so the SmartUI renderer can reach a Storybook on `localhost` or on your internal network, and stops the tunnel once the build finishes. The URL can be a Storybook dev server started with `npm run storybook` (webpack or Vite builder) or any hosted build.



The tunnel needs your TestMu AI (Formerly LambdaTest) username and access key. Pass them as options or set them in the environment:



```bash

smartui storybook http://localhost:6006 --config .smartui.json --userName <LT_USERNAME> --accessKey <LT_ACCESS_KEY>

```



```bash

export LT_USERNAME="<your username>"

export LT_ACCESS_KEY="<your access key>"

smartui storybook http://localhost:6006 --config .smartui.json

```



Keep the CLI running until it reports the build result: the tunnel stays open until the build finishes or fails, or until the CLI has waited two hours, in which case it closes the tunnel and exits with a non-zero code. If the dev server is still compiling when you run the command, open the Storybook once in a browser first so that the first render does not time out.



For a Storybook URL the renderer keeps the load on your tunnel low: the stories are split into chunks of `chunkSize` stories (default 50 for a Storybook URL, minimum 25, maximum 100) and each chunk renders every configured browser, viewport and custom viewport one after another, reusing the assets it already fetched through the tunnel. A chunk therefore produces `chunkSize × browsers × viewports` screenshots; lower `chunkSize` in the config file for Storybooks with many browsers and viewports so that individual chunks stay short.



You can always provide a path to the `storybook-static` directory instead of the local Storybook URL. Use `--help` for more information on usage.



### Capture only the stories a commit affects



With a static build, `--only-changed` (or `"onlyChanged": true` in the `storybook` block of the config file) captures only the stories that changed since the build SmartUI compares against: the latest approved build on the project's baseline branch. The CLI diffs that build's commit against `HEAD` (plus uncommitted changes), follows Storybook's module graph from each changed file to the story files that import it, and renders only those stories. Every other story's screenshots are copied from that baseline build, so the build still has every story.



```bash

npx storybook build --stats-json

smartui storybook ./storybook-static --config .smartui.json --only-changed

```



- Build Storybook with `--stats-json` (Storybook 7 and later) or `--webpack-stats-json` (Storybook 6.4 to 6.5), so that `preview-stats.json` is in the static build directory.

- Every commit since the baseline build counts, so a pull request with several commits, or a push of several commits to the baseline branch, is fully covered.

- A shallow checkout is fine when the baseline commit is among the last 500 commits of the baseline branch: the CLI fetches it with `git fetch --depth=500 origin <baseline branch>`. Otherwise use `fetch-depth: 0`. When the project has no approved baseline build yet, or its commit cannot be fetched, every story is captured.

- Every story is captured, with the reason printed, when a changed file cannot be traced: for example a CSS file pulled in with `@import` (Vite builds), anything under `.storybook/` or imported by a preview file, `package.json`, the SmartUI config file, or a lockfile bump of a package that no story imports (build tooling such as Vite, PostCSS or Babel). Markdown, CI configuration and test files are ignored.

- When no story is affected, a build is still created with every story carried from the baseline build, so the commit gets its SmartUI status as usual.



### Local testing with TestMu AI Tunnel



To test locally hosted apps, set up the TestMu AI tunnel. OS-specific guides:



- [Local Testing on Windows](https://www.testmuai.com/support/docs/local-testing-for-windows/)

- [Local Testing on macOS](https://www.testmuai.com/support/docs/local-testing-for-macos/)

- [Local Testing on Linux](https://www.testmuai.com/support/docs/local-testing-for-linux/)



This applies to a `storybook-static` build whose pages need a tunnel to load assets. For a Storybook URL the CLI starts its own tunnel and the `tunnel` block in the config file is ignored. Configure the tunnel in your SmartUI config:



```json

{

  "tunnel": true

}

```



## Contributions



Contributions are welcome. Open an issue to discuss your idea before submitting a pull request. When reporting bugs, include your Node.js version, OS, and npm version.



## TestMu AI (Formerly LambdaTest) Community



Connect with testers and developers in the [TestMu AI Community](https://community.testmuai.com/). Ask questions, share what you are building, and discuss best practices in test automation and DevOps.

  

## TestMu AI (Formerly LambdaTest) Certifications



Earn free [TestMu AI Certifications](https://www.testmuai.com/certifications/) for testers, developers, and QA engineers. Validate your skills in Selenium, Cypress, Playwright, Appium, Espresso and more. Industry-recognized, shareable on LinkedIn, and built by practitioners, not marketers.



## Learning Resources by TestMu AI (Formerly LambdaTest)



Learn modern testing through tutorials, guides, videos, and weekly updates:



* [SmartUI with Storybook](https://www.testmuai.com/support/docs/smart-ui-storybook/?utm_source=github&utm_medium=referral)

* [TestMu AI Blog](https://www.testmuai.com/blog/)

* [TestMu AI Learning Hub](https://www.testmuai.com/learning-hub/)

* [TestMu AI on YouTube](https://www.youtube.com/@TestMuAI)

* [TestMu AI Newsletter](https://www.testmuai.com/newsletter/)

  

## LambdaTest is Now TestMu AI



On **January 12, 2026**, [LambdaTest evolved to TestMu AI](https://www.testmuai.com/lambdatest-is-now-testmuai/), the world's first fully autonomous **Agentic AI Quality Engineering Platform**.



Same team. Same infrastructure. Same customer accounts. All existing LambdaTest logins, scripts, capabilities, and integrations continue to work without change.



ð Find the new home for [LambdaTest](https://www.testmuai.com).



### How LambdaTest Evolved into TestMu AI



In 2017, we launched LambdaTest with a simple mission: make testing fast, reliable, and accessible. As LambdaTest grew, we expanded into Test Intelligence, Visual Regression Testing, Accessibility Testing, API Testing, and Performance Testing, covering the full depth of the testing lifecycle.



As software development entered the AI era, testing had to evolve, too. We rebuilt the architecture to be AI-native from the ground up, with autonomous agents that **plan, author, execute, analyze, and optimize tests** while keeping humans in the loop. The platform integrates with your repos, CI, IDEs, and terminals, continuously learning from every code change and development signal.



That evolution earned a new name: **TestMu AI**, built for an AI-first future of quality engineering. TestMu is not a new name for us. It is the name of our annual community conference, which has brought together 100,000+ quality engineers to discuss how AI would reshape testing, long before that became an industry norm. 



What started as a high-performance cloud testing platform has transformed into an AI-native, multi-agent system powering a connected, end-to-end quality layer. That evolution defined a new identity: LambdaTest evolved into TestMu AI, built for an AI-first future of quality engineering.



## Support



Got a question? Email [support@testmuai.com](mailto:support@testmuai.com) or chat with us 24x7 from our chat portal.

