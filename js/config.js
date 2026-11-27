/* PDFSmith settings shared by everyone who uses this copy of the app.
 *
 * OneDrive & SharePoint: after registering PDFSmith in Microsoft Entra ID (see README →
 * "Connect OneDrive & SharePoint"), put its Application (client) ID here so nobody has to
 * enter it. Leave the tenant as 'organizations' (any work account) or use your Directory
 * (tenant) ID to allow only your company. The client ID is not a secret.
 */
window.PE = window.PE || {};
window.PE.config = {
  microsoft: {
    clientId: '',
    tenant: 'organizations',
  },
};
