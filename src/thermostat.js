'use strict';

class ThermostatAccessory {
  constructor(platform, room) {
    this.platform = platform;
    this.api = platform.tadoApi;
    this.log = platform.log;
    this.hap = platform.hap;
    this.name = room.name;
    this.roomId = room.id;

    this._currentTemp = room.sensorDataPoints && room.sensorDataPoints.insideTemperature
      ? room.sensorDataPoints.insideTemperature.value : 20;
    this._targetTemp = room.setting && room.setting.temperature
      ? room.setting.temperature.value : 20;
    this._currentHeatingState = room.heatingPower && room.heatingPower.percentage > 0 ? 1 : 0;
    this._targetHeatingState = room.setting && room.setting.power === 'ON' ? 1 : 0;
    this._humidity = room.sensorDataPoints && room.sensorDataPoints.humidity
      ? room.sensorDataPoints.humidity.percentage : 0;

    const uuid = platform.api.hap.uuid.generate('tado-x-room-' + room.id);
    this.accessory = new platform.api.platformAccessory(this.name, uuid);
    this.accessory.category = platform.api.hap.Categories.THERMOSTAT;
    this._setupServices();
  }

  _setupServices() {
    const { Service, Characteristic } = this.hap;
    const self = this;

    const info = this.accessory.getService(Service.AccessoryInformation) ||
      this.accessory.addService(Service.AccessoryInformation);
    info
      .setCharacteristic(Characteristic.Manufacturer, 'Tado')
      .setCharacteristic(Characteristic.Model, 'Tado X Thermostat')
      .setCharacteristic(Characteristic.SerialNumber, 'room-' + this.roomId);

    this.thermostatService = this.accessory.getService(Service.Thermostat) ||
      this.accessory.addService(Service.Thermostat, this.name);

    this.thermostatService
      .getCharacteristic(Characteristic.CurrentHeatingCoolingState)
      .onGet(function() { return self._currentHeatingState; });

    this.thermostatService
      .getCharacteristic(Characteristic.TargetHeatingCoolingState)
      .setProps({ validValues: [0, 1, 3] })
      .onGet(function() { return self._targetHeatingState; })
      .onSet(function(value) {
        self.log.info('[' + self.name + '] Set heating state: ' + value);
        if (value === 0) {
          return self.api.setRoomPower(self.roomId, false).then(function() {
            self._targetHeatingState = 0;
            self._currentHeatingState = 0;
          });
        } else if (value === 3) {
          return self.api.resumeRoomSchedule(self.roomId).then(function() {
            self._targetHeatingState = 3;
          });
        } else {
          return self.api.setRoomPower(self.roomId, true).then(function() {
            self._targetHeatingState = 1;
          });
        }
      });

    this.thermostatService
      .getCharacteristic(Characteristic.CurrentTemperature)
      .onGet(function() { return self._currentTemp; });

    this.thermostatService
      .getCharacteristic(Characteristic.TargetTemperature)
      .setProps({ minValue: 5, maxValue: 25, minStep: 0.5 })
      .onGet(function() { return self._targetTemp; })
      .onSet(function(value) {
        self.log.info('[' + self.name + '] Set temperature: ' + value + '\u00b0C');
        self._targetTemp = value;
        return self.api.setRoomTemperature(self.roomId, value).then(function() {
          self._targetHeatingState = 1;
          self.thermostatService
            .getCharacteristic(Characteristic.TargetHeatingCoolingState)
            .updateValue(1);
        });
      });

    this.thermostatService
      .getCharacteristic(Characteristic.TemperatureDisplayUnits)
      .onGet(function() { return 0; })
      .onSet(function() {});

    this.thermostatService
      .getCharacteristic(Characteristic.CurrentRelativeHumidity)
      .onGet(function() { return self._humidity; });
  }

  updateFromRoomData(room) {
    const { Characteristic } = this.hap;

    this._currentTemp = room.sensorDataPoints && room.sensorDataPoints.insideTemperature
      ? room.sensorDataPoints.insideTemperature.value : this._currentTemp;
    this._humidity = room.sensorDataPoints && room.sensorDataPoints.humidity
      ? room.sensorDataPoints.humidity.percentage : this._humidity;
    this._targetTemp = room.setting && room.setting.temperature
      ? room.setting.temperature.value : this._targetTemp;
    this._currentHeatingState = room.heatingPower && room.heatingPower.percentage > 0 ? 1 : 0;

    if (!room.manualControlTermination) {
      this._targetHeatingState = room.setting && room.setting.power === 'OFF' ? 0 : 3;
    } else {
      this._targetHeatingState = 1;
    }

    this.thermostatService.getCharacteristic(Characteristic.CurrentTemperature).updateValue(this._currentTemp);
    this.thermostatService.getCharacteristic(Characteristic.CurrentRelativeHumidity).updateValue(this._humidity);
    this.thermostatService.getCharacteristic(Characteristic.TargetTemperature).updateValue(this._targetTemp);
    this.thermostatService.getCharacteristic(Characteristic.CurrentHeatingCoolingState).updateValue(this._currentHeatingState);
    this.thermostatService.getCharacteristic(Characteristic.TargetHeatingCoolingState).updateValue(this._targetHeatingState);
  }
}

module.exports = ThermostatAccessory;
