#include <Wire.h>
#include <Adafruit_MPU6050.h>
#include <Adafruit_Sensor.h>
#include <WiFi.h>
#include <HTTPClient.h>

Adafruit_MPU6050 mpu;

// ----- Buzzer -----
const int buzzerPin = 2;

// ----- Fall Detection Parameters -----
const float FALL_THRESHOLD = 2.5;
const unsigned long ALERT_DURATION = 2000;

// ----- WiFi -----
const char* ssid = "Wokwi-GUEST";
const char* password = "";

// ----- ThingSpeak Settings -----
const char* server = "http://api.thingspeak.com/update";
const char* apiKey = "PNKYAGHPX5I5HDGR";  

// ------------- Arduino setup -------------
void setup() {
  Serial.begin(115200);
  pinMode(buzzerPin, OUTPUT);

  // Initialize MPU6050
  if (!mpu.begin()) {
    Serial.println("Couldn't find MPU6050! Check wiring.");
    while (1);
  }
  mpu.setAccelerometerRange(MPU6050_RANGE_2_G);
  mpu.setGyroRange(MPU6050_RANGE_250_DEG);
  mpu.setFilterBandwidth(MPU6050_BAND_21_HZ);
  Serial.println("MPU6050 initialized.");

  // Connect to WiFi
  Serial.print("Connecting to WiFi...");
  WiFi.begin(ssid, password);
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println(" connected!");
}

// --------- Arduino loop -------------
void loop() {
  sensors_event_t a, g, temp;
  mpu.getEvent(&a, &g, &temp);

  float ax = a.acceleration.x / 9.81;
  float ay = a.acceleration.y / 9.81;
  float az = a.acceleration.z / 9.81;

  float aTotal = sqrt(ax * ax + ay * ay + az * az);

  Serial.print("Accel: ");
  Serial.print(ax, 2); Serial.print(", ");
  Serial.print(ay, 2); Serial.print(", ");
  Serial.print(az, 2); Serial.print(" | Total: ");
  Serial.println(aTotal, 2);

  // 🚨 Fall Detection with buzzer
  if (aTotal > FALL_THRESHOLD) {
    Serial.println("⚠️ FALL DETECTED!");
    digitalWrite(buzzerPin, HIGH);
    delay(ALERT_DURATION);
    digitalWrite(buzzerPin, LOW);
  }

  // 📡 Always send data to ThingSpeak (even if no fall)
  if (WiFi.status() == WL_CONNECTED) {
    HTTPClient http;
    String url = String(server) + "?api_key=" + apiKey + "&field1=" + String(aTotal, 2);
    http.begin(url);
    int httpResponseCode = http.GET();
    if (httpResponseCode > 0) {
      Serial.print("ThingSpeak Response: ");
      Serial.println(httpResponseCode);
    } else {
      Serial.print("Error sending data: ");
      Serial.println(httpResponseCode);
    }
    http.end();
  }

  delay(5000); // Adjust sampling rate if needed
}
