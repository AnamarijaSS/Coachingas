const fs = require('fs');

// Osnovne nastavitve so v app.json. Tu samo dodamo datoteko Firebase za obvestila na Androidu:
// v EAS je shranjena kot skrivna datoteka GOOGLE_SERVICES_JSON, lokalno kot ./google-services.json.
module.exports = ({ config }) => {
  const googleServicesFile = process.env.GOOGLE_SERVICES_JSON ?? (fs.existsSync('./google-services.json') ? './google-services.json' : undefined);
  return { ...config, android: { ...config.android, ...(googleServicesFile ? { googleServicesFile } : {}) } };
};
