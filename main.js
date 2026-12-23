// MoonBeam loads manifest.siteProfiles and their declared adapters directly
// without executing main.js during docsite import or sync.
// This minimal lifecycle entry satisfies the plugin bundle contract.

module.exports = {
  onload() {
    // Declarative siteProfiles are mounted by the host automatically.
  },
  onunload() {}
}
