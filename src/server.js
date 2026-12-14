const env = require('./config/env');
const app = require('./app');

app.listen(env.PORT, () => {
  console.log(`DriveDrop server listening on ${env.BASE_URL} (port ${env.PORT}, ${env.NODE_ENV})`);
});
