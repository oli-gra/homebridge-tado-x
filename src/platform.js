'use strict';

const path = require('path');
const TadoXApi = require('./api');
const ThermostatAccessory = require('./thermostat');
const HotWaterAccessory = require('./hotwater');
const OccupancyAccessory = require('./occupancy');

const PLUGIN_NAME = 'homebridge-tado-x';
const PLATFORM_NAME = 'TadoX';
const DEFAULT_POLL_INTERVAL = 300;

class TadoXPlatform {
  constructor(log, config, api) {
    this.log = log;
    this.config = config;
    this.api = api;
    this.hap = api.hap;
    this.accessories = [];
    this._thermostatAccessories = new Map();
    this._hotWaterAccessory = null;
    this._occupancyAccessory = null;

    if (!config || !config.homeId) {
      this.log.error('homebridge-tado-x: Missing required config field: homeId');
      return;
    }

    this.homeId = config.homeId;
    this.pollInterval = (config.pollInterval || DEFAULT_POLL_INTERVAL) * 1000;
    this.tokenPath = config.tokenPath ||
      path.join(api.user.storagePath(), 'tado_tokens.json');

    this.tadoApi = new TadoXApi(this.homeId, this.tokenPath, log);

    this.log.info(
      'Tado X platform initialised (home: ' + this.homeId +
      ', poll: ' + (config.pollInterval || DEFAULT_POLL_INTERVAL) + 's)'
    );

    const self = this;
    api.on('didFinishLaunching', function() {
      self.log.info('Tado X: Discovering devices...');
      self._discoverDevices();
    });
  }

  configureAccessory(accessory) {
    this.accessories.push(accessory);
  }

  _discoverDevices() {
    const self = this;

    self.tadoApi.getRooms().then(function(rooms) {
      self.log.info('Found ' + rooms.length + ' room(s)');

      rooms.forEach(function(room) {
        self.log.info('  Room ' + room.id + ': ' + room.name);
        const acc = new ThermostatAccessory(self, room);
        self._thermostatAccessories.set(room.id, acc);
        self.api.registerPlatformAccessories(PLUGIN_NAME, PLATFORM_NAME, [acc.accessory]);
      });

      // Hot water
      return self.tadoApi.getHotWaterState().then(function(hwState) {
        if (hwState) {
          self.log.info('  Hot water: found');
          self._hotWaterAccessory = new HotWaterAccessory(self);
          return self._hotWaterAccessory.updateState().then(function() {
            self.api.registerPlatformAccessories(PLUGIN_NAME, PLATFORM_NAME,
              [self._hotWaterAccessory.accessory]);
          });
        }
      }).catch(function(e) {
        self.log.warn('Hot water not available:', e.message);
      });

    }).then(function() {
      // Occupancy
      self._occupancyAccessory = new OccupancyAccessory(self);
      return self._occupancyAccessory.updateState().then(function() {
        self.api.registerPlatformAccessories(PLUGIN_NAME, PLATFORM_NAME,
          [self._occupancyAccessory.accessory]);
      });

    }).then(function() {
      self._startPolling();

    }).catch(function(e) {
      self.log.error('Failed to discover Tado X devices:', e.message);
      self.log.error(
        'Make sure tado_tokens.json exists. Run:\n' +
        '  node ' + path.join(__dirname, 'authorise.js') +
        ' <homeId> [tokenPath]'
      );
    });
  }

  _startPolling() {
    const self = this;
    self.log.info('Starting poll every ' + (self.pollInterval / 1000) + 's');
    self._pollTimer = setInterval(function() { self._poll(); }, self.pollInterval);
    setTimeout(function() { self._poll(); }, 5000);
  }

  _poll() {
    const self = this;
    self.log.debug('Polling Tado X...');

    self.tadoApi.getRooms().then(function(rooms) {
      rooms.forEach(function(room) {
        const acc = self._thermostatAccessories.get(room.id);
        if (acc) acc.updateFromRoomData(room);
      });
    }).catch(function(e) {
      self.log.error('Poll error (rooms):', e.message);
    });

    if (self._hotWaterAccessory) {
      self._hotWaterAccessory.updateState();
    }

    if (self._occupancyAccessory) {
      self._occupancyAccessory.updateState();
    }
  }
}

module.exports = TadoXPlatform;
