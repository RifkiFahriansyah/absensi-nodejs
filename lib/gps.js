/**
 * GPS utility functions — port of Laravel's App\Services\GpsService
 */

function calculateDistance(lat1, lon1, lat2, lon2) {
  const earthRadius = 6371000; // meters
  const latDiff = deg2rad(lat2 - lat1);
  const lonDiff = deg2rad(lon2 - lon1);
  const a =
    Math.sin(latDiff / 2) * Math.sin(latDiff / 2) +
    Math.cos(deg2rad(lat1)) *
      Math.cos(deg2rad(lat2)) *
      Math.sin(lonDiff / 2) *
      Math.sin(lonDiff / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return earthRadius * c;
}

function deg2rad(deg) {
  return deg * (Math.PI / 180);
}

function isWithinRadius(lat, lon, officeLat, officeLon, radiusMeters) {
  const distance = calculateDistance(lat, lon, officeLat, officeLon);
  return distance <= radiusMeters;
}

function getDistanceFromOffice(lat, lon, officeLat, officeLon) {
  const distance = calculateDistance(lat, lon, officeLat, officeLon);
  if (distance < 1000) {
    return Math.round(distance) + ' meter';
  }
  return (distance / 1000).toFixed(1) + ' km';
}

module.exports = { calculateDistance, isWithinRadius, getDistanceFromOffice };
