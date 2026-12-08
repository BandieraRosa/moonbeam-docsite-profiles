// MoonBeam reads validated JSON profiles from manifest.siteProfiles directly
// without executing plugin code during docsite import or sync.
// This minimal lifecycle entry satisfies the plugin bundle contract.

module.exports = {
  activate() {
    // Declarative siteProfiles are mounted by the host automatically.
  },
  deactivate() {}
}
