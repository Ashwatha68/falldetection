const express = require("express");
const fetch = require("node-fetch"); // node-fetch@2 required for Node <18
const twilio = require("twilio");
const path = require("path");

const app = express();
const PORT = 3000;

// --- Twilio Credentials ---
const accountSid = "your account id";
const authToken = "your auth token";
const client = twilio(accountSid, authToken);

const twilioFrom = "your trial number"; // Your Twilio trial phone number
const caretakerPhone = "mobile number of caretaker"; // Caretaker’s verified phone number

// --- ThingSpeak Settings ---
const channelId = "your channel id";
const fieldNum = 1;
const readApiKey = "your thingspeak api"; // ✅ Private Read API Key
const threshold = 2.5; // Fall detection threshold

// --- Cooldown Tracking ---
let lastAlertTime = 0; // timestamp of last alert
const ALERT_COOLDOWN = 30 * 1000; // 30 seconds

// Serve frontend files
app.use(express.static("public"));

// --- API to check ThingSpeak data and trigger alerts ---
app.get("/check-fall", async (req, res) => {
  try {
    const url = `https://api.thingspeak.com/channels/${channelId}/fields/${fieldNum}.json?api_key=${readApiKey}&results=1`;
    const response = await fetch(url);
    const data = await response.json();

    if (!data.feeds || data.feeds.length === 0) {
      return res.status(404).json({ error: "No data available" });
    }

    const lastEntry = data.feeds[data.feeds.length - 1];
    let rawValue = lastEntry[`field${fieldNum}`];

    if (!rawValue || rawValue.trim() === "") {
      console.warn("ThingSpeak returned empty field:", rawValue);
      return res.json({ alert: false, value: 0 });
    }

    const latestValue = Number(rawValue);
    if (isNaN(latestValue)) {
      console.warn("Invalid ThingSpeak value:", rawValue);
      return res.json({ alert: false, value: 0 });
    }

    console.log("Latest Value from ThingSpeak:", latestValue);

    if (latestValue > threshold) {
      const nowMs = Date.now();

      // ⏳ Check cooldown
      if (nowMs - lastAlertTime >= ALERT_COOLDOWN) {
        lastAlertTime = nowMs; // reset timer
        try {
          // Twilio Call
          const call = await client.calls.create({
            url: "http://demo.twilio.com/docs/voice.xml",
            to: caretakerPhone,
            from: twilioFrom,
          });
          console.log("✅ Call SID:", call.sid);

          // Twilio SMS
          try {
            const msg = await client.messages.create({
              body: "⚠ Patient movement detected! Please check immediately.",
              from: twilioFrom,
              to: caretakerPhone,
            });
            console.log("✅ SMS SID:", msg.sid);
          } catch (smsErr) {
            if (smsErr.code === 63038) {
              console.warn("⚠ SMS daily limit reached. Skipping SMS.");
            } else {
              throw smsErr;
            }
          }

          res.json({ alert: true, value: latestValue });
        } catch (twilioErr) {
          console.error("❌ Twilio Error:", twilioErr);
          res.status(500).json({ error: "Failed to send Twilio alert" });
        }
      } else {
        console.log("⏳ Cooldown active, skipping new alert");
        res.json({ alert: true, value: latestValue, cooldown: true });
      }
    } else {
      res.json({ alert: false, value: latestValue });
    }
  } catch (fetchErr) {
    console.error("❌ Fetch Error:", fetchErr);
    res.status(500).json({ error: "Failed to fetch ThingSpeak data" });
  }
});

// Serve index.html at root
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

// Start server
app.listen(PORT, () => {
  console.log(`🚀 Server running at http://localhost:${PORT}`);
});
