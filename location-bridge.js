import { Geolocation } from '@capacitor/geolocation';

// Expose the native Capacitor geolocation API to the offline HTML app.
window.AppGeolocation = Geolocation;
