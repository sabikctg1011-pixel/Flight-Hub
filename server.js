import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

const PORT = Number(process.env.PORT || 3001);
const PROVIDER = (process.env.FLIGHT_PROVIDER || "mock").toLowerCase();
const SERPAPI_KEY = process.env.SERPAPI_KEY || "";

const CACHE_TTL_MS = 10 * 60 * 1000;
const cache = new Map();

// অফার বোর্ড (ম্যানুয়াল/কিউরেটেড — লাইভ টার্মস যাচাই করে আপডেট করবে)
let offers = [
  {
      id: "off-1",
          tag: "bKash / Card",
              title: "লোকাল ও গালফ রুটে প্রোমো (T&C যাচাই করুন)",
                  valid: "পোর্টাল অনুযায়ী",
                      note: "কোট দেওয়ার আগে চেকআউট চার্জ মিলিয়ে নাও"
                        },
                          {
                              id: "off-2",
                                  tag: "Crypto / Travala",
                                      title: "USDT/BNB পেমেন্ট অপশন (নেটওয়ার্ক ও FX স্প্রেড প্রযোজ্য)",
                                          valid: "লাইভ চেকআউট",
                                              note: "কনভার্সন রেট আলাদা হলে Extra Fee-এ বসাও"
                                                }
                                                ];

                                                function makeKey(q) {
                                                  return JSON.stringify({
                                                      from: (q.from || "").toUpperCase(),
                                                          to: (q.to || "").toUpperCase(),
                                                              date: q.date || "",
                                                                  returnDate: q.returnDate || "",
                                                                      cabin: q.cabin || "1",
                                                                          pax: Number(q.pax || 1),
                                                                              airline: (q.airline || "").toUpperCase(),
                                                                                  provider: PROVIDER
                                                                                    });
                                                                                    }

                                                                                    app.get("/api/offers", (_req, res) => {
                                                                                      res.json({ isLive: false, offers });
                                                                                      });

                                                                                      app.post("/api/offers", (req, res) => {
                                                                                        const { tag, title, valid, note } = req.body || {};
                                                                                          if (!title) return res.status(400).json({ error: "title required" });
                                                                                            const item = {
                                                                                                id: "off-" + Date.now(),
                                                                                                    tag: tag || "Promo",
                                                                                                        title,
                                                                                                            valid: valid || "Active",
                                                                                                                note: note || ""
                                                                                                                  };
                                                                                                                    offers.unshift(item);
                                                                                                                      res.json({ ok: true, item });
                                                                                                                      });

                                                                                                                      async function searchSerpApi(q) {
                                                                                                                        const params = new URLSearchParams({
                                                                                                                            engine: "google_flights",
                                                                                                                                departure_id: q.from.toUpperCase(),
                                                                                                                                    arrival_id: q.to.toUpperCase(),
                                                                                                                                        outbound_date: q.date,
                                                                                                                                            currency: "BDT",
                                                                                                                                                hl: "en",
                                                                                                                                                    travel_class: q.cabin || "1",
                                                                                                                                                        adults: String(q.pax || 1),
                                                                                                                                                            type: q.returnDate ? "1" : "2",
                                                                                                                                                                api_key: SERPAPI_KEY
                                                                                                                                                                  });
                                                                                                                                                                    if (q.returnDate) params.set("return_date", q.returnDate);

                                                                                                                                                                      const url = `https://serpapi.com/search.json?${params.toString()}`;
                                                                                                                                                                        const resp = await fetch(url);
                                                                                                                                                                          if (!resp.ok) {
                                                                                                                                                                              throw new Error(`SerpAPI HTTP ${resp.status}`);
                                                                                                                                                                                }
                                                                                                                                                                                  const data = await resp.json();

                                                                                                                                                                                    const rawList = [...(data.best_flights || []), ...(data.other_flights || [])];
                                                                                                                                                                                      const mapped = rawList.map((f, idx) => {
                                                                                                                                                                                          const leg0 = f.flights?.[0] || {};
                                                                                                                                                                                              const legLast = f.flights?.[f.flights.length - 1] || leg0;
                                                                                                                                                                                                  return {
                                                                                                                                                                                                        id: `gf-${idx}`,
                                                                                                                                                                                                              source: "Google Flights (via SerpApi)",
                                                                                                                                                                                                                    sourceUrl: `https://www.google.com/travel/flights`,
                                                                                                                                                                                                                          airline: leg0.airline || "Unknown",
                                                                                                                                                                                                                                flightNo: leg0.flight_number || "",
                                                                                                                                                                                                                                      from: leg0.departure_airport?.id || q.from.toUpperCase(),
                                                                                                                                                                                                                                            to: legLast.arrival_airport?.id || q.to.toUpperCase(),
                                                                                                                                                                                                                                                  departTime: leg0.departure_airport?.time || "",
                                                                                                                                                                                                                                                        arriveTime: legLast.arrival_airport?.time || "",
                                                                                                                                                                                                                                                              durationMin: f.total_duration || 0,
                                                                                                                                                                                                                                                                    stops: Math.max((f.flights?.length || 1) - 1, 0),
                                                                                                                                                                                                                                                                          price: Number(f.price || 0),
                                                                                                                                                                                                                                                                                currency: "BDT",
                                                                                                                                                                                                                                                                                      baggage: "Check fare rules"
                                                                                                                                                                                                                                                                                          };
                                                                                                                                                                                                                                                                                            });

                                                                                                                                                                                                                                                                                              const filtered = q.airline
                                                                                                                                                                                                                                                                                                  ? mapped.filter((x) => x.airline.toLowerCase().includes(q.airline.toLowerCase()))
                                                                                                                                                                                                                                                                                                      : mapped;

                                                                                                                                                                                                                                                                                                        filtered.sort((a, b) => (a.price || 999999999) - (b.price || 999999999));
                                                                                                                                                                                                                                                                                                          return filtered;
                                                                                                                                                                                                                                                                                                          }

                                                                                                                                                                                                                                                                                                          app.post("/api/search", async (req, res) => {
                                                                                                                                                                                                                                                                                                            const q = req.body || {};
                                                                                                                                                                                                                                                                                                              if (!q.from || !q.to || !q.date) {
                                                                                                                                                                                                                                                                                                                  return res.status(400).json({ error: "from, to, date আবশ্যক" });
                                                                                                                                                                                                                                                                                                                    }

                                                                                                                                                                                                                                                                                                                      const key = makeKey(q);
                                                                                                                                                                                                                                                                                                                        const cached = cache.get(key);
                                                                                                                                                                                                                                                                                                                          if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
                                                                                                                                                                                                                                                                                                                              return res.json({ ...cached.data, cached: true });
                                                                                                                                                                                                                                                                                                                                }

                                                                                                                                                                                                                                                                                                                                  if (PROVIDER !== "serpapi" || !SERPAPI_KEY) {
                                                                                                                                                                                                                                                                                                                                      return res.json({
                                                                                                                                                                                                                                                                                                                                            isLive: false,
                                                                                                                                                                                                                                                                                                                                                  provider: "mock",
                                                                                                                                                                                                                                                                                                                                                        message: "SERPAPI_KEY সেট করা নেই। লাইভ প্রাইস ছাড়া কাস্টমার কোট তৈরি করবে না।",
                                                                                                                                                                                                                                                                                                                                                              results: []
                                                                                                                                                                                                                                                                                                                                                                  });
                                                                                                                                                                                                                                                                                                                                                                    }

                                                                                                                                                                                                                                                                                                                                                                      try {
                                                                                                                                                                                                                                                                                                                                                                          const results = await searchSerpApi(q);
                                                                                                                                                                                                                                                                                                                                                                              const payload = { isLive: true, provider: "serpapi", cached: false, results };
                                                                                                                                                                                                                                                                                                                                                                                  cache.set(key, { ts: Date.now(), data: payload });
                                                                                                                                                                                                                                                                                                                                                                                      res.json(payload);
                                                                                                                                                                                                                                                                                                                                                                                        } catch (err) {
                                                                                                                                                                                                                                                                                                                                                                                            res.status(502).json({ isLive: false, error: err.message, results: [] });
                                                                                                                                                                                                                                                                                                                                                                                              }
                                                                                                                                                                                                                                                                                                                                                                                              });

                                                                                                                                                                                                                                                                                                                                                                                              app.listen(PORT, () => {
                                                                                                                                                                                                                                                                                                                                                                                                console.log(`Flight Hub running at http://localhost:${PORT} (provider=${PROVIDER})`);
                                                                                                                                                                                                                                                                                                                                                                                                });