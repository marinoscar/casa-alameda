# Releases

A tag publishes the package `casa-alameda` on npm. GitHub does it, and no npm token is stored anywhere.

## Once: the first release, by the owner

npm accepts GitHub as a publisher only for a package that exists, so the first release is made by hand.

1. Make an account on [npmjs.com](https://www.npmjs.com/signup) and turn on two-factor authentication.
2. In a terminal:

   ```bash
   git clone https://github.com/marinoscar/casa-alameda && cd casa-alameda
   npm login
   npm publish --access public
   ```

3. On npmjs.com open the package, then **Settings > Trusted publishing > GitHub Actions**, and fill in:

   | Field | Value |
   |---|---|
   | Organization or user | `marinoscar` |
   | Repository | `casa-alameda` |
   | Workflow filename | `release.yml` |
   | Environment | empty |

4. In the same settings choose **Require two-factor authentication and disallow tokens**.
5. Check it on any computer: `npx casa-alameda@latest --version`

## Every release after that

1. In a pull request, raise the version: `npm version minor --no-git-tag-version`. Also raise `KIT_VERSION` in `lib/simulate.mjs` when the history of the company changes.
2. When it is merged:

   ```bash
   git checkout main && git pull
   git tag "v$(node -p 'require("./package.json").version')" && git push --tags
   ```

The workflow runs all tests, compares the tag with the version, and publishes. A failed test stops it.

People who used `install.sh` get a new version as soon as it is on `main`: `casa-alameda update` compares the two versions. So raise the version only when `main` is ready for them.
