// ============================================
// SKY JOURNAL — main.js
// Live weather via Open-Meteo (no API key needed)
// ============================================

class SkyJournal {

  constructor(rootElm) {
    this.rootElm = rootElm;
    this.state = {
      loading: true,
      error: null,
      location: null,   // { name, country, lat, lon }
      weather: null,
      suggestions: [],
      searchTimeout: null
    };
  }

  async init() {
    this.renderLoading('Finding your sky…');
    // Try geolocation first, fall back to a default city
    try {
      const pos = await this.getGeolocation();
      await this.loadByCoords(pos.lat, pos.lon, 'My Location');
    } catch (e) {
      await this.loadByCityName('Osaka');
    }
  }

  // ─────────────────────────────────────────
  // Geolocation
  // ─────────────────────────────────────────
  getGeolocation() {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) return reject(new Error('no geo'));
      navigator.geolocation.getCurrentPosition(
        pos => resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
        err => reject(err),
        { timeout: 6000 }
      );
    });
  }

  // ─────────────────────────────────────────
  // API calls (Open-Meteo — free, no key)
  // ─────────────────────────────────────────
  async geocodeCity(name) {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=5&language=en&format=json`;
    const res = await fetch(url);
    const data = await res.json();
    return data.results || [];
  }

  async reverseGeocode(lat, lon) {
    // Open-Meteo doesn't have reverse geocode; use a lightweight fallback name
    try {
      const url = `https://geocoding-api.open-meteo.com/v1/search?name=&count=1&latitude=${lat}&longitude=${lon}`;
      const res = await fetch(url);
      const data = await res.json();
      if (data.results && data.results[0]) return data.results[0];
    } catch (e) { /* ignore */ }
    return null;
  }

  async fetchWeather(lat, lon) {
    const params = new URLSearchParams({
      latitude: lat,
      longitude: lon,
      current: 'temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,wind_direction_10m,pressure_msl,uv_index',
      hourly: 'temperature_2m,weather_code,precipitation_probability',
      daily: 'temperature_2m_max,temperature_2m_min,weather_code,sunrise,sunset,uv_index_max,precipitation_probability_max',
      timezone: 'auto',
      forecast_days: '10'
    });
    const url = `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('Weather fetch failed');
    return res.json();
  }

  // ─────────────────────────────────────────
  // Load orchestration
  // ─────────────────────────────────────────
  async loadByCoords(lat, lon, fallbackName) {
    this.renderLoading('Reading the sky…');
    try {
      const [weather, place] = await Promise.all([
        this.fetchWeather(lat, lon),
        this.reverseGeocode(lat, lon)
      ]);
      this.state.location = place
        ? { name: place.name, country: place.country_code, lat, lon }
        : { name: fallbackName || 'My Location', country: '', lat, lon };
      this.state.weather = weather;
      this.state.loading = false;
      this.state.error = null;
      this.render();
    } catch (e) {
      this.state.error = "Couldn't load the weather. Check your connection and try again.";
      this.state.loading = false;
      this.render();
    }
  }

  async loadByCityName(name) {
    this.renderLoading('Finding ' + name + '…');
    try {
      const results = await this.geocodeCity(name);
      if (!results.length) {
        this.state.error = `No place found for "${name}". Try a different spelling.`;
        this.state.loading = false;
        this.render();
        return;
      }
      const place = results[0];
      const weather = await this.fetchWeather(place.latitude, place.longitude);
      this.state.location = {
        name: place.name,
        country: place.country_code,
        admin: place.admin1 || '',
        lat: place.latitude,
        lon: place.longitude
      };
      this.state.weather = weather;
      this.state.loading = false;
      this.state.error = null;
      this.render();
    } catch (e) {
      this.state.error = "Couldn't reach the weather service. Try again in a moment.";
      this.state.loading = false;
      this.render();
    }
  }

  // ─────────────────────────────────────────
  // Weather code → condition mapping
  // WMO weather codes (used by Open-Meteo)
  // ─────────────────────────────────────────
  static codeMap(code) {
    const map = {
      0:  { label: 'Clear sky',          icon: 'sun' },
      1:  { label: 'Mostly clear',       icon: 'sun' },
      2:  { label: 'Partly cloudy',      icon: 'cloud-sun' },
      3:  { label: 'Cloudy',             icon: 'cloud' },
      45: { label: 'Foggy',              icon: 'fog' },
      48: { label: 'Icy fog',            icon: 'fog' },
      51: { label: 'Light drizzle',      icon: 'rain' },
      53: { label: 'Drizzle',            icon: 'rain' },
      55: { label: 'Heavy drizzle',      icon: 'rain' },
      56: { label: 'Light freezing rain',icon: 'rain' },
      57: { label: 'Freezing rain',      icon: 'rain' },
      61: { label: 'Light rain',         icon: 'rain' },
      63: { label: 'Rain',               icon: 'rain' },
      65: { label: 'Heavy rain',         icon: 'rain' },
      66: { label: 'Freezing rain',      icon: 'rain' },
      67: { label: 'Heavy freezing rain',icon: 'rain' },
      71: { label: 'Light snow',         icon: 'snow' },
      73: { label: 'Snow',               icon: 'snow' },
      75: { label: 'Heavy snow',         icon: 'snow' },
      77: { label: 'Snow grains',        icon: 'snow' },
      80: { label: 'Rain showers',       icon: 'rain' },
      81: { label: 'Rain showers',       icon: 'rain' },
      82: { label: 'Violent showers',    icon: 'rain' },
      85: { label: 'Snow showers',       icon: 'snow' },
      86: { label: 'Heavy snow showers', icon: 'snow' },
      95: { label: 'Thunderstorm',       icon: 'storm' },
      96: { label: 'Storm w/ hail',      icon: 'storm' },
      99: { label: 'Severe storm',       icon: 'storm' }
    };
    return map[code] || { label: 'Unknown', icon: 'cloud' };
  }

  // ─────────────────────────────────────────
  // Sky theming based on condition + time
  // ─────────────────────────────────────────
  applySkyTheme(code, isDay) {
    const themes = {
      clear_day:   { top: '#6db7e8', mid: '#a6d4ee', bottom: '#fbe8c8', glow: 'rgba(255,221,140,0.6)' },
      clear_night: { top: '#0e1a3a', mid: '#2a3c66', bottom: '#5b6d99', glow: 'rgba(140,160,255,0.25)' },
      cloud_day:   { top: '#8ea3b8', mid: '#b9c8d6', bottom: '#e6e3da', glow: 'rgba(255,255,255,0.35)' },
      cloud_night: { top: '#1b2435', mid: '#36465f', bottom: '#5c6a80', glow: 'rgba(170,190,230,0.18)' },
      rain_day:    { top: '#5e7488', mid: '#869bab', bottom: '#cdd3d2', glow: 'rgba(220,230,235,0.3)' },
      rain_night:  { top: '#10171f', mid: '#222e3b', bottom: '#3e4c5a', glow: 'rgba(150,170,200,0.15)' },
      snow_day:    { top: '#a9c4d8', mid: '#d3e3ed', bottom: '#f5f7f6', glow: 'rgba(255,255,255,0.5)' },
      snow_night:  { top: '#1c2a3d', mid: '#3a4d63', bottom: '#6b7f93', glow: 'rgba(200,220,255,0.2)' },
      storm:       { top: '#2b3340', mid: '#4a5566', bottom: '#7c8694', glow: 'rgba(255,236,150,0.2)' },
      fog:         { top: '#9aa6ad', mid: '#c4ccd0', bottom: '#e8e8e4', glow: 'rgba(255,255,255,0.3)' }
    };

    const { icon } = SkyJournal.codeMap(code);
    let key;
    if (icon === 'storm') key = 'storm';
    else if (icon === 'fog') key = 'fog';
    else if (icon === 'snow') key = isDay ? 'snow_day' : 'snow_night';
    else if (icon === 'rain') key = isDay ? 'rain_day' : 'rain_night';
    else if (icon === 'cloud' || icon === 'cloud-sun') key = isDay ? 'cloud_day' : 'cloud_night';
    else key = isDay ? 'clear_day' : 'clear_night';

    const t = themes[key];
    const root = document.documentElement;
    root.style.setProperty('--sky-top', t.top);
    root.style.setProperty('--sky-mid', t.mid);
    root.style.setProperty('--sky-bottom', t.bottom);
    root.style.setProperty('--sun-glow', t.glow);

    // Adjust ink/glass for night themes for legibility
    if (!isDay || icon === 'storm') {
      root.style.setProperty('--ink', '#f3f5fa');
      root.style.setProperty('--ink-60', 'rgba(243,245,250,0.65)');
      root.style.setProperty('--ink-40', 'rgba(243,245,250,0.42)');
      root.style.setProperty('--glass', 'rgba(255,255,255,0.08)');
      root.style.setProperty('--glass-strong', 'rgba(255,255,255,0.14)');
      root.style.setProperty('--glass-border', 'rgba(255,255,255,0.18)');
    } else {
      root.style.setProperty('--ink', '#20283a');
      root.style.setProperty('--ink-60', 'rgba(32,40,58,0.6)');
      root.style.setProperty('--ink-40', 'rgba(32,40,58,0.4)');
      root.style.setProperty('--glass', 'rgba(255,255,255,0.30)');
      root.style.setProperty('--glass-strong', 'rgba(255,255,255,0.5)');
      root.style.setProperty('--glass-border', 'rgba(255,255,255,0.45)');
    }
  }

  // ─────────────────────────────────────────
  // SVG weather icons (animated)
  // ─────────────────────────────────────────
  static icon(iconName, size = 48) {
    const s = size;
    switch (iconName) {
      case 'sun':
        return `
        <svg class="icon-sun" viewBox="0 0 48 48" width="${s}" height="${s}" fill="none">
          <circle cx="24" cy="24" r="10" fill="#f6b352"/>
          <g class="rays" stroke="#f6b352" stroke-width="3" stroke-linecap="round">
            <line x1="24" y1="2"  x2="24" y2="8"/>
            <line x1="24" y1="40" x2="24" y2="46"/>
            <line x1="2"  y1="24" x2="8"  y2="24"/>
            <line x1="40" y1="24" x2="46" y2="24"/>
            <line x1="7.5"  y1="7.5"  x2="11.8" y2="11.8"/>
            <line x1="36.2" y1="36.2" x2="40.5" y2="40.5"/>
            <line x1="7.5"  y1="40.5" x2="11.8" y2="36.2"/>
            <line x1="36.2" y1="11.8" x2="40.5" y2="7.5"/>
          </g>
        </svg>`;
      case 'cloud-sun':
        return `
        <svg class="icon-cloudsun" viewBox="0 0 48 48" width="${s}" height="${s}" fill="none">
          <g class="rays" stroke="#f6b352" stroke-width="3" stroke-linecap="round" transform="translate(-4,-2)">
            <circle cx="20" cy="16" r="7" fill="#f6b352" stroke="none"/>
            <line x1="20" y1="2"  x2="20" y2="5"/>
            <line x1="9"  y1="16" x2="12" y2="16"/>
            <line x1="11.8" y1="7.8" x2="13.9" y2="9.9"/>
          </g>
          <path d="M11 33a8 8 0 0 1 1-15.9A10 10 0 0 1 31.5 19 7.5 7.5 0 0 1 30 33H11Z" fill="#cfd8e3"/>
          <path d="M11 33a8 8 0 0 1 1-15.9A10 10 0 0 1 31.5 19 7.5 7.5 0 0 1 30 33H11Z" fill="#e9eef3" opacity="0.6"/>
        </svg>`;
      case 'cloud':
        return `
        <svg class="icon-cloud" viewBox="0 0 48 48" width="${s}" height="${s}" fill="none">
          <path class="cloud-back" d="M9 36a8 8 0 0 1 1-15.9A10.5 10.5 0 0 1 30.5 21 8 8 0 0 1 29 36H9Z" fill="#b8c4d2"/>
          <path d="M15 38a7 7 0 0 1 .8-13.9A9.2 9.2 0 0 1 34 26 7 7 0 0 1 33 38H15Z" fill="#e3e9f0"/>
        </svg>`;
      case 'rain':
        return `
        <svg class="icon-rain" viewBox="0 0 48 48" width="${s}" height="${s}" fill="none">
          <path d="M11 28a8 8 0 0 1 1-15.9A10.5 10.5 0 0 1 32.5 13 8 8 0 0 1 31 28H11Z" fill="#9aacc0"/>
          <path d="M16 30a7 7 0 0 1 .8-13.9A9.2 9.2 0 0 1 35 17 7 7 0 0 1 34 30H16Z" fill="#cdd9e4"/>
          <g class="drops" stroke="#6f97c2" stroke-width="2.5" stroke-linecap="round">
            <line class="drop" x1="17" y1="34" x2="15" y2="40"/>
            <line class="drop" x1="24" y1="34" x2="22" y2="40"/>
            <line class="drop" x1="31" y1="34" x2="29" y2="40"/>
          </g>
        </svg>`;
      case 'snow':
        return `
        <svg class="icon-snow" viewBox="0 0 48 48" width="${s}" height="${s}" fill="none">
          <path d="M11 27a8 8 0 0 1 1-15.9A10.5 10.5 0 0 1 32.5 12 8 8 0 0 1 31 27H11Z" fill="#c3d2e0"/>
          <path d="M16 29a7 7 0 0 1 .8-13.9A9.2 9.2 0 0 1 35 16 7 7 0 0 1 34 29H16Z" fill="#eef3f7"/>
          <g class="flakes" fill="#a9c2db">
            <circle class="flake" cx="17" cy="35" r="2"/>
            <circle class="flake" cx="24" cy="35" r="2"/>
            <circle class="flake" cx="31" cy="35" r="2"/>
          </g>
        </svg>`;
      case 'storm':
        return `
        <svg class="icon-storm" viewBox="0 0 48 48" width="${s}" height="${s}" fill="none">
          <path d="M11 25a8 8 0 0 1 1-15.9A10.5 10.5 0 0 1 32.5 10 8 8 0 0 1 31 25H11Z" fill="#8492a6"/>
          <path d="M16 27a7 7 0 0 1 .8-13.9A9.2 9.2 0 0 1 35 14 7 7 0 0 1 34 27H16Z" fill="#aebccb"/>
          <path class="bolt" d="M25 26l-6 9h5l-2 7 7-10h-5l3-6h-2Z" fill="#f6c84c"/>
        </svg>`;
      case 'fog':
        return `
        <svg class="icon-fog" viewBox="0 0 48 48" width="${s}" height="${s}" fill="none">
          <path d="M11 22a8 8 0 0 1 1-15.9A10.5 10.5 0 0 1 32.5 7 8 8 0 0 1 31 22H11Z" fill="#c9cfd6" opacity="0.8"/>
          <g stroke="#aab4bf" stroke-width="2.5" stroke-linecap="round">
            <line x1="8"  y1="29" x2="40" y2="29"/>
            <line x1="12" y1="35" x2="36" y2="35"/>
            <line x1="8"  y1="41" x2="40" y2="41"/>
          </g>
        </svg>`;
      default:
        return SkyJournal.icon('cloud', size);
    }
  }

  // ─────────────────────────────────────────
  // Render helpers
  // ─────────────────────────────────────────
  buildEl(html) {
    const div = document.createElement('div');
    div.innerHTML = html.trim();
    return div.firstElementChild;
  }

  renderLoading(msg) {
    this.rootElm.innerHTML = `
      <div id="app-inner">
        <div class="state-screen">
          <div class="loader-ring"></div>
          <div class="state-title">${msg}</div>
        </div>
      </div>`;
  }

  formatDayLabel(dateStr, idx) {
    if (idx === 0) return 'Today';
    const d = new Date(dateStr + 'T00:00:00');
    return d.toLocaleDateString('en-US', { weekday: 'short' });
  }

  formatHour(timeStr, idx) {
    if (idx === 0) return 'Now';
    const d = new Date(timeStr);
    let h = d.getHours();
    const ampm = h >= 12 ? 'PM' : 'AM';
    h = h % 12; if (h === 0) h = 12;
    return `${h}${ampm}`;
  }

  buildSummary(current, daily, tempUnit) {
    const { label } = SkyJournal.codeMap(current.weather_code);
    const hi = Math.round(daily.temperature_2m_max[0]);
    const lo = Math.round(daily.temperature_2m_min[0]);
    const wind = Math.round(current.wind_speed_10m);
    const precipProb = daily.precipitation_probability_max[0];

    let lines = `<strong>${label}</strong> right now, with a high of <strong>${hi}°</strong> and a low of <strong>${lo}°</strong> today. `;
    if (precipProb >= 40) {
      lines += `There's a <strong>${precipProb}%</strong> chance of precipitation. `;
    } else {
      lines += `Conditions should stay fairly dry. `;
    }
    lines += `Wind gusts around <strong>${wind} ${tempUnit === '°F' ? 'mph' : 'km/h'}</strong>.`;
    return lines;
  }

  // ─────────────────────────────────────────
  // Main render
  // ─────────────────────────────────────────
  render() {
    if (this.state.loading) return this.renderLoading('Loading…');

    if (this.state.error) {
      this.rootElm.innerHTML = '';
      this.rootElm.appendChild(this.renderTopbar());
      const errEl = this.buildEl(`
        <div class="state-screen">
          <svg class="state-icon" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="24" cy="24" r="20"/>
            <line x1="24" y1="14" x2="24" y2="26"/>
            <circle cx="24" cy="33" r="1.5" fill="currentColor"/>
          </svg>
          <div class="state-title">Something went sideways</div>
          <div class="state-sub">${this.state.error}</div>
        </div>`);
      this.rootElm.querySelector('#app-inner') ?
        this.rootElm.querySelector('#app-inner').appendChild(errEl) :
        this.rootElm.appendChild(errEl);
      return;
    }

    const { weather, location } = this.state;
    const current = weather.current;
    const daily   = weather.daily;
    const hourly  = weather.hourly;
    const isDay   = current.is_day === 1;

    this.applySkyTheme(current.weather_code, isDay);

    const condition = SkyJournal.codeMap(current.weather_code);
    const tempUnit  = weather.current_units.temperature_2m; // "°C" or "°F"

    // ── Build hourly strip (next 12 hours) ──
    const nowIdx = hourly.time.findIndex(t => new Date(t) >= new Date(current.time)) || 0;
    const hourItems = [];
    for (let i = nowIdx; i < Math.min(nowIdx + 12, hourly.time.length); i++) {
      const hc = SkyJournal.codeMap(hourly.weather_code[i]);
      hourItems.push(`
        <div class="hour-item">
          <div class="hour-label ${i === nowIdx ? 'now' : ''}">${this.formatHour(hourly.time[i], i - nowIdx)}</div>
          <div class="hour-icon">${SkyJournal.icon(hc.icon, 28)}</div>
          <div class="hour-temp">${Math.round(hourly.temperature_2m[i])}°</div>
        </div>`);
    }

    // ── Build daily forecast (10 days) ──
    const allLows  = daily.temperature_2m_min;
    const allHighs = daily.temperature_2m_max;
    const globalLo = Math.min(...allLows);
    const globalHi = Math.max(...allHighs);
    const span = globalHi - globalLo || 1;

    const dayRows = daily.time.map((dateStr, i) => {
      const dc = SkyJournal.codeMap(daily.weather_code[i]);
      const lo = Math.round(allLows[i]);
      const hi = Math.round(allHighs[i]);
      const leftPct  = ((lo - globalLo) / span) * 100;
      const widthPct = ((hi - lo) / span) * 100;
      return `
        <div class="day-row">
          <div class="day-name ${i === 0 ? 'today' : ''}">${this.formatDayLabel(dateStr, i)}</div>
          <div class="day-icon">${SkyJournal.icon(dc.icon, 26)}</div>
          <div class="day-bar-track">
            <div class="day-bar-fill" style="left:${leftPct}%; width:${widthPct}%"></div>
          </div>
          <div class="day-lo">${lo}°</div>
          <div class="day-hi">${hi}°</div>
        </div>`;
    }).join('');

    // ── Sunrise / sunset arc ──
    const sunrise = new Date(daily.sunrise[0]);
    const sunset  = new Date(daily.sunset[0]);
    const now     = new Date(current.time);
    const dayLen  = sunset - sunrise;
    const elapsed = now - sunrise;
    let sunPct = Math.min(Math.max(elapsed / dayLen, 0), 1);
    if (!isDay) sunPct = now < sunrise ? 0 : 1;

    const arcX = 10 + sunPct * 180;
    const arcY = 50 - Math.sin(sunPct * Math.PI) * 40;

    // ── Location label ──
    const locName = location.name || 'Unknown';
    const locSub  = [location.admin, location.country].filter(Boolean).join(', ');

    const dateLabel = new Date(current.time).toLocaleDateString('en-US', {
      weekday: 'long', month: 'long', day: 'numeric'
    });

    const html = `
      <div id="app-inner">
        ${this.topbarHTML()}

        <div class="hero">
          <div class="hero-eyebrow">${locSub || 'Current Location'}</div>
          <div class="hero-location">${locName}</div>
          <div class="hero-date">${dateLabel}</div>
          <div class="hero-temp-row">
            <div class="hero-icon">${SkyJournal.icon(condition.icon, 84)}</div>
            <div class="hero-temp">${Math.round(current.temperature_2m)}<span class="deg">°</span></div>
          </div>
          <div class="hero-condition">${condition.label}</div>
          <div class="hero-minmax">
            Feels like ${Math.round(current.apparent_temperature)}° &nbsp;·&nbsp;
            H:<span class="hi">${Math.round(daily.temperature_2m_max[0])}°</span>
            &nbsp; L:${Math.round(daily.temperature_2m_min[0])}°
          </div>
        </div>

        <div class="summary-card">
          ${this.buildSummary(current, daily, tempUnit)}
        </div>

        <div class="section-label">Hourly forecast</div>
        <div class="hourly-card">
          <div class="hourly-scroll">${hourItems.join('')}</div>
        </div>

        <div class="section-label">10-day forecast</div>
        <div class="daily-card">${dayRows}</div>

        <div class="section-label">Conditions</div>
        <div class="details-grid">

          <div class="detail-card">
            <div class="detail-label">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 12h14a3 3 0 1 0-3-3M2 6h10M2 18h12a3 3 0 1 0-3 3"/></svg>
              Wind
            </div>
            <div class="detail-value">${Math.round(current.wind_speed_10m)}<span class="detail-unit"> ${tempUnit === '°F' ? 'mph' : 'km/h'}</span></div>
            <div class="detail-sub">Direction ${Math.round(current.wind_direction_10m)}°</div>
          </div>

          <div class="detail-card">
            <div class="detail-label">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2C8 8 5 11 5 14a7 7 0 1 0 14 0c0-3-3-6-7-12Z"/></svg>
              Humidity
            </div>
            <div class="detail-value">${current.relative_humidity_2m}<span class="detail-unit">%</span></div>
            <div class="detail-sub">Relative humidity</div>
          </div>

          <div class="detail-card">
            <div class="detail-label">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"/><path d="M12 1v3M12 20v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M1 12h3M20 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/></svg>
              UV Index
            </div>
            <div class="detail-value">${Math.round(current.uv_index)}</div>
            <div class="detail-sub">${current.uv_index < 3 ? 'Low' : current.uv_index < 6 ? 'Moderate' : current.uv_index < 8 ? 'High' : 'Very High'}</div>
          </div>

          <div class="detail-card">
            <div class="detail-label">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>
              Pressure
            </div>
            <div class="detail-value">${Math.round(current.pressure_msl)}<span class="detail-unit"> hPa</span></div>
            <div class="detail-sub">Sea level pressure</div>
          </div>

          <div class="detail-card" style="grid-column: span 2">
            <div class="detail-label">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2"/></svg>
              Sunrise &amp; Sunset
            </div>
            <svg class="sun-arc-svg" viewBox="0 0 200 60" preserveAspectRatio="none">
              <path d="M10 50 Q100 -20 190 50" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="3 4" opacity="0.35"/>
              <circle cx="${arcX}" cy="${arcY}" r="6" fill="#f6b352"/>
            </svg>
            <div class="detail-sub" style="display:flex; justify-content:space-between">
              <span>↑ ${sunrise.toLocaleTimeString('en-US', {hour:'numeric', minute:'2-digit'})}</span>
              <span>↓ ${sunset.toLocaleTimeString('en-US', {hour:'numeric', minute:'2-digit'})}</span>
            </div>
          </div>

        </div>

        <div class="footer-note">Data by Open-Meteo · Sky Journal</div>
      </div>`;

    this.rootElm.innerHTML = '';
    this.rootElm.appendChild(this.buildEl(html));
    this.attachTopbarListeners();
  }

  // ─────────────────────────────────────────
  // Top bar (search + locate) — built once, re-attached on each render
  // ─────────────────────────────────────────
  topbarHTML() {
    return `
      <div class="topbar">
        <div class="search-wrap">
          <input class="search-input" id="searchInput" type="text" placeholder="Search for a city…" autocomplete="off" />
          <button class="search-btn" id="searchBtn" aria-label="Search">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          </button>
          <div class="suggestions" id="suggestions" style="display:none"></div>
        </div>
        <button class="locate-btn" id="locateBtn" aria-label="Use my location">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/><circle cx="12" cy="12" r="8"/></svg>
        </button>
      </div>`;
  }

  renderTopbar() {
    return this.buildEl(`<div id="app-inner">${this.topbarHTML()}</div>`);
  }

  attachTopbarListeners() {
    const input    = this.rootElm.querySelector('#searchInput');
    const btn      = this.rootElm.querySelector('#searchBtn');
    const locate   = this.rootElm.querySelector('#locateBtn');
    const suggBox  = this.rootElm.querySelector('#suggestions');

    if (!input) return;

    const doSearch = () => {
      const val = input.value.trim();
      if (!val) return;
      suggBox.style.display = 'none';
      this.loadByCityName(val);
    };

    btn.addEventListener('click', doSearch);
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') doSearch();
    });

    // Live suggestions
    input.addEventListener('input', () => {
      clearTimeout(this.state.searchTimeout);
      const val = input.value.trim();
      if (val.length < 2) {
        suggBox.style.display = 'none';
        return;
      }
      this.state.searchTimeout = setTimeout(async () => {
        const results = await this.geocodeCity(val);
        if (!results.length) {
          suggBox.style.display = 'none';
          return;
        }
        suggBox.innerHTML = results.map(r => `
          <div class="suggestion-item" data-lat="${r.latitude}" data-lon="${r.longitude}" data-name="${r.name}">
            ${r.name}
            <div class="sub">${[r.admin1, r.country].filter(Boolean).join(', ')}</div>
          </div>`).join('');
        suggBox.style.display = 'block';

        suggBox.querySelectorAll('.suggestion-item').forEach(item => {
          item.addEventListener('click', () => {
            const lat = parseFloat(item.dataset.lat);
            const lon = parseFloat(item.dataset.lon);
            suggBox.style.display = 'none';
            input.value = '';
            this.loadByCityNameCoords(item.dataset.name, lat, lon);
          });
        });
      }, 300);
    });

    // Hide suggestions on outside click
    document.addEventListener('click', e => {
      if (!this.rootElm.contains(e.target)) return;
      if (!e.target.closest('.search-wrap')) suggBox.style.display = 'none';
    }, { once: true });

    // Geolocation button
    locate.addEventListener('click', async () => {
      locate.classList.add('loading');
      try {
        const pos = await this.getGeolocation();
        await this.loadByCoords(pos.lat, pos.lon, 'My Location');
      } catch (e) {
        this.state.error = 'Location access denied. Search for a city instead.';
        this.render();
      } finally {
        const newLocate = this.rootElm.querySelector('#locateBtn');
        if (newLocate) newLocate.classList.remove('loading');
      }
    });
  }

  async loadByCityNameCoords(name, lat, lon) {
    this.renderLoading('Loading ' + name + '…');
    try {
      const [weather, place] = await Promise.all([
        this.fetchWeather(lat, lon),
        Promise.resolve({ name })
      ]);
      this.state.location = { name, country: '', lat, lon };
      this.state.weather = weather;
      this.state.loading = false;
      this.state.error = null;
      this.render();
    } catch (e) {
      this.state.error = "Couldn't load that location's weather.";
      this.state.loading = false;
      this.render();
    }
  }
}

// ─── Boot ─────────────────────────────────────
const app = new SkyJournal(document.getElementById('app'));
app.init();
