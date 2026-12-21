import { Geolocation } from '@capacitor/geolocation';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

// Expose native Capacitor APIs to the offline HTML app.
window.AppGeolocation = Geolocation;
window.AppFilesystem = { Filesystem, Directory };
window.AppShare = { Share };
