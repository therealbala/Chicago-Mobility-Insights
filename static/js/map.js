
const CHICAGO_BOUNDS = L.latLngBounds(
    [41.60, -87.95],
    [42.05, -87.50]
);

const map = L.map("map", {
    preferCanvas: true,
    maxBounds: CHICAGO_BOUNDS,
    maxBoundsViscosity: 0.85,
    minZoom: 10,
    maxZoom: 18
}).fitBounds(CHICAGO_BOUNDS);

L.tileLayer(
    "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19
    }
).addTo(map);


const hotspotLayer = L.layerGroup().addTo(map);
const attractionLayer = L.layerGroup().addTo(map);
const routeLayer = L.layerGroup().addTo(map);
const userLayer = L.layerGroup().addTo(map);

const canvasRenderer = L.canvas({ padding: 0.5 });


const attractions = [

    {
        name: "Millennium Park",
        lat: 41.8826,
        lon: -87.6226,
        icon: "🌳",
        category: "Parks",
        desc: "Cloud Gate and public art.",
        url: "https://www.millenniumpark.org/"
    },

    {
        name: "Navy Pier",
        lat: 41.8917,
        lon: -87.6078,
        icon: "🎡",
        category: "Entertainment",
        desc: "Lakefront attractions and sightseeing.",
        url: "https://www.navypier.org/"
    },

    {
        name: "Art Institute of Chicago",
        lat: 41.8796,
        lon: -87.6237,
        icon: "🎨",
        category: "Museums",
        desc: "Art museum and galleries.",
        url: "https://www.artic.edu/"
    },

    {
        name: "Willis Tower Skydeck",
        lat: 41.8789,
        lon: -87.6359,
        icon: "🏙️",
        category: "Landmarks",
        desc: "Skydeck and city views.",
        url: "https://theskydeck.com/"
    },

    {
        name: "Field Museum",
        lat: 41.8663,
        lon: -87.6170,
        icon: "🦖",
        category: "Museums",
        desc: "Natural history museum.",
        url: "https://www.fieldmuseum.org/"
    },

    {
        name: "Shedd Aquarium",
        lat: 41.8676,
        lon: -87.6140,
        icon: "🐠",
        category: "Museums",
        desc: "Aquatic life exhibits.",
        url: "https://www.sheddaquarium.org/"
    },

    {
        name: "Adler Planetarium",
        lat: 41.8663,
        lon: -87.6069,
        icon: "🪐",
        category: "Museums",
        desc: "Astronomy and space science.",
        url: "https://www.adlerplanetarium.org/"
    },

    {
        name: "Chicago Riverwalk",
        lat: 41.8870,
        lon: -87.6290,
        icon: "🚶",
        category: "Parks",
        desc: "Riverfront walking and sightseeing.",
        url: "https://www.chicagoriverwalk.us/"
    },

    {
        name: "Magnificent Mile",
        lat: 41.8947,
        lon: -87.6244,
        icon: "🛍️",
        category: "Shopping",
        desc: "Shopping and restaurants.",
        url: "https://www.themagnificentmile.com/"
    },

    {
        name: "Lincoln Park Zoo",
        lat: 41.9210,
        lon: -87.6338,
        icon: "🦁",
        category: "Parks",
        desc: "Zoo and green space.",
        url: "https://www.lpzoo.org/"
    },

    {
        name: "Wrigley Field",
        lat: 41.9484,
        lon: -87.6553,
        icon: "⚾",
        category: "Sports",
        desc: "Historic baseball stadium.",
        url: "https://www.mlb.com/cubs/ballpark"
    },

    {
        name: "United Center",
        lat: 41.8807,
        lon: -87.6742,
        icon: "🏀",
        category: "Sports",
        desc: "Sports and entertainment arena.",
        url: "https://www.unitedcenter.com/"
    },

    {
        name: "Chinatown",
        lat: 41.8527,
        lon: -87.6320,
        icon: "🥢",
        category: "Food districts",
        desc: "Restaurants and cultural district.",
        url: "https://www.choosechicago.com/neighborhoods/chinatown/"
    },

    {
        name: "Grant Park",
        lat: 41.8722,
        lon: -87.6190,
        icon: "🌲",
        category: "Parks",
        desc: "Downtown park and lakefront green space.",
        url: "https://www.chicago.gov/city/en/depts/dca/supp_info/grant_park.html"
    },

    {
        name: "Chicago Cultural Center",
        lat: 41.8837,
        lon: -87.6280,
        icon: "🏛️",
        category: "Landmarks",
        desc: "Historic building and exhibitions.",
        url: "https://www.chicago.gov/city/en/depts/dca/supp_info/chicago_culturalcenter.html"
    }

];


function markerIcon(emoji) {

    return L.divIcon({
        className: "",
        html: `<div class="place-icon">${emoji}</div>`,
        iconSize: [29, 29],
        iconAnchor: [14, 14]
    });

}


function renderAttractions() {

    attractionLayer.clearLayers();

    attractions.forEach(place => {

        const popup = `
            <b>${place.name}</b><br>
            ${place.category}<br>
            ${place.desc}<br>
            <a href="${place.url}"
               target="_blank"
               rel="noopener">
               Official information
            </a>
        `;

        L.marker(
            [place.lat, place.lon],
            { icon: markerIcon(place.icon) }
        )
        .bindPopup(popup)
        .addTo(attractionLayer);

    });

}

renderAttractions();


function renderHotspots(points) {

    hotspotLayer.clearLayers();

    if (!points || !points.length) {
        document.getElementById("hotspot-count").textContent =
            "No pickup coordinates available";
        return;
    }

    const maxTrips = Math.max(
        ...points.map(p => p.trips),
        1
    );

    points.forEach(point => {

        const ratio = point.trips / maxTrips;

        let color;

        if (ratio > 0.7) {
            color = "#b42318";
        } else if (ratio > 0.4) {
            color = "#d97706";
        } else {
            color = "#1d4e89";
        }

        const radius = 4 + 14 * Math.sqrt(ratio);

        L.circleMarker(
            [point.lat, point.lon],
            {
                renderer: canvasRenderer,
                radius: radius,
                color: color,
                fillColor: color,
                fillOpacity: 0.58,
                weight: 1
            }
        )
        .bindPopup(`
            <b>Taxi pickup activity</b><br>
            ${Number(point.trips).toLocaleString()} trips
            <br><small>Historical selected-period activity.</small>
        `)
        .addTo(hotspotLayer);

    });

    document.getElementById("hotspot-count").textContent =
        points.length.toLocaleString() + " pickup cells";

}


function setLayerVisible(name, visible) {

    const layer = name === "hotspots"
        ? hotspotLayer
        : attractionLayer;

    const button = document.querySelector(
        `[data-layer="${name}"]`
    );

    if (visible) {
        map.addLayer(layer);
        button.classList.add("active");
    } else {
        map.removeLayer(layer);
        button.classList.remove("active");
    }

}


document.querySelectorAll("[data-layer]").forEach(button => {

    button.addEventListener("click", () => {

        const name = button.dataset.layer;

        const layer = name === "hotspots"
            ? hotspotLayer
            : attractionLayer;

        setLayerVisible(name, !map.hasLayer(layer));

    });

});


function focusPlace(name) {

    const place = attractions.find(
        p => p.name === name
    );

    if (!place) return;

    if (!map.hasLayer(attractionLayer)) {
        setLayerVisible("attractions", true);
    }

    map.setView(
        [place.lat, place.lon],
        15
    );

    attractionLayer.eachLayer(layer => {

        const position = layer.getLatLng();

        if (
            Math.abs(position.lat - place.lat) < 0.00001 &&
            Math.abs(position.lng - place.lon) < 0.00001
        ) {
            layer.openPopup();
        }

    });

}


// Current location: one-time location lookup.
function showMyLocation() {

    if (!navigator.geolocation) {
        alert("Geolocation is not supported.");
        return;
    }

    document.getElementById("app-status").textContent =
        "Finding location...";

    navigator.geolocation.getCurrentPosition(

        position => {

            const lat = position.coords.latitude;
            const lon = position.coords.longitude;
            const accuracy = position.coords.accuracy;

            userLayer.clearLayers();

            L.circle(
                [lat, lon],
                {
                    radius: accuracy,
                    color: "#1d4e89",
                    fillColor: "#60a5fa",
                    fillOpacity: 0.12
                }
            ).addTo(userLayer);

            L.marker([lat, lon])
                .bindPopup("Your current location")
                .addTo(userLayer)
                .openPopup();

            // Allow viewing locations outside Chicago temporarily.
            map.setMaxBounds(null);
            map.setMinZoom(3);
            map.setView([lat, lon], 15);

            document.getElementById("app-status").textContent =
                `Location found ±${Math.round(accuracy)} m`;

        },

        error => {

            document.getElementById("app-status").textContent =
                error.code === 1
                    ? "Location permission denied"
                    : "Location unavailable";

        },

        {
            enableHighAccuracy: true,
            timeout: 15000,
            maximumAge: 0
        }

    );

}


function resetChicago() {

    map.setMaxBounds(CHICAGO_BOUNDS);
    map.setMinZoom(10);
    map.fitBounds(CHICAGO_BOUNDS);

}


document.getElementById("locate")
    .addEventListener("click", showMyLocation);

document.getElementById("reset-map")
    .addEventListener("click", resetChicago);
