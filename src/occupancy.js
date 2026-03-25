'use strict';

class OccupancyAccessory {
  constructor(platform) {
    this.platform = platform;
    this.api = platform.tadoApi;
    this.log = platform.log;
    this.hap = platform.hap;
    this.name = 'Home Occupancy';
    this._occupied = false;
    this._geoTrackingDisabled = false;

    const uuid = platform.api.hap.uuid.generate('tado-x-occupancy');
    this.accessory = new platform.api.platformAccessory(this.name, uuid);
    this.accessory.category = platform.api.hap.Categories.SENSOR;
    this._setupServices();
  }

  _setupServices() {
    const { Service, Characteristic } = this.hap;
    const self = this;

    const info = this.accessory.getService(Service.AccessoryInformation) ||
      this.accessory.addService(Service.AccessoryInformation);
    info
      .setCharacteristic(Characteristic.Manufacturer, 'Tado')
      .setCharacteristic(Characteristic.Model, 'Tado X Presence')
      .setCharacteristic(Characteristic.SerialNumber, 'presence-sensor');

    this.occupancyService = this.accessory.getService(Service.OccupancySensor) ||
      this.accessory.addService(Service.OccupancySensor, this.name);

    this.occupancyService
      .getCharacteristic(Characteristic.OccupancyDetected)
      .onGet(function() {
        return self._occupied
          ? Characteristic.OccupancyDetected.OCCUPANCY_DETECTED
          : Characteristic.OccupancyDetected.OCCUPANCY_NOT_DETECTED;
      });

    this.occupancyService
      .getCharacteristic(Characteristic.StatusFault)
      .onGet(function() {
        return self._geoTrackingDisabled
          ? Characteristic.StatusFault.GENERAL_FAULT
          : Characteristic.StatusFault.NO_FAULT;
      });
  }

  updateState() {
    const self = this;
    return self.api.getMobileDevices().then(function(devices) {
      const geoEnabled = devices.filter(function(d) {
        return d.settings && d.settings.geoTrackingEnabled;
      });
      self._geoTrackingDisabled = geoEnabled.length === 0;

      if (geoEnabled.length > 0) {
        self._occupied = geoEnabled.some(function(d) {
          return d.location && d.location.atHome === true;
        });
        self.log.debug('[Occupancy] occupied: ' + self._occupied);
      } else {
        self.log.warn(
          '[Occupancy] No devices have geo-tracking enabled. ' +
          'Enable it in the Tado app under Settings \u2192 Your Devices.'
        );
      }

      self.occupancyService
        .getCharacteristic(self.hap.Characteristic.OccupancyDetected)
        .updateValue(
          self._occupied
            ? self.hap.Characteristic.OccupancyDetected.OCCUPANCY_DETECTED
            : self.hap.Characteristic.OccupancyDetected.OCCUPANCY_NOT_DETECTED
        );
    }).catch(function(e) {
      self.log.error('[Occupancy] Failed to get state:', e.message);
    });
  }
}

module.exports = OccupancyAccessory;
