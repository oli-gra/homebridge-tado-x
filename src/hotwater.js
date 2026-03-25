'use strict';

const BOOST_DURATION_MINUTES = 30;

class HotWaterAccessory {
  constructor(platform) {
    this.platform = platform;
    this.api = platform.tadoApi;
    this.log = platform.log;
    this.hap = platform.hap;
    this.name = 'Hot Water Boost';
    this._isBoosting = false;

    const uuid = platform.api.hap.uuid.generate('tado-x-hot-water-boost');
    this.accessory = new platform.api.platformAccessory(this.name, uuid);
    this.accessory.category = platform.api.hap.Categories.SWITCH;
    this._setupServices();
  }

  _setupServices() {
    const { Service, Characteristic } = this.hap;
    const self = this;

    const info = this.accessory.getService(Service.AccessoryInformation) ||
      this.accessory.addService(Service.AccessoryInformation);
    info
      .setCharacteristic(Characteristic.Manufacturer, 'Tado')
      .setCharacteristic(Characteristic.Model, 'Tado X Hot Water')
      .setCharacteristic(Characteristic.SerialNumber, 'hot-water-boost');

    this.switchService = this.accessory.getService(Service.Switch) ||
      this.accessory.addService(Service.Switch, this.name);

    this.switchService
      .getCharacteristic(Characteristic.On)
      .onGet(function() { return self._isBoosting; })
      .onSet(function(value) {
        if (value) {
          self.log.info('[Hot Water] Boost ON for ' + BOOST_DURATION_MINUTES + ' minutes');
          return self.api.boostHotWater().then(function(res) {
            if (res.status >= 200 && res.status < 300) {
              self._isBoosting = true;
              // Auto-reset after boost duration
              setTimeout(function() {
                self._isBoosting = false;
                self.switchService
                  .getCharacteristic(Characteristic.On)
                  .updateValue(false);
              }, BOOST_DURATION_MINUTES * 60 * 1000);
            } else {
              self.log.error('[Hot Water] Boost failed: ' + JSON.stringify(res.body));
              setTimeout(function() {
                self.switchService
                  .getCharacteristic(Characteristic.On)
                  .updateValue(false);
              }, 500);
            }
          });
        } else {
          self.log.info('[Hot Water] Resuming schedule');
          return self.api.resumeHotWaterSchedule().then(function() {
            self._isBoosting = false;
          });
        }
      });
  }

  updateState() {
    const self = this;
    return self.api.getHotWaterState().then(function(state) {
      self._isBoosting = state && state.state === 'BOOST';
      self.switchService
        .getCharacteristic(self.hap.Characteristic.On)
        .updateValue(self._isBoosting);
    }).catch(function(e) {
      self.log.error('[Hot Water] Failed to get state:', e.message);
    });
  }
}

module.exports = HotWaterAccessory;
