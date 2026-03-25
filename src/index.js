'use strict';

const TadoXPlatform = require('./platform');

module.exports = (api) => {
  api.registerPlatform('TadoX', TadoXPlatform);
};
