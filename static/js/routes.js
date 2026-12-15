
const categories = [
    "All",
    ...new Set(attractions.map(p => p.category))
];

let activeCategory = "All";
let selectedStops = [];
let plannedRoute = null;


function setPdfAvailability(enabled) {
    const button = document.getElementById("save-route-pdf");
    if (button) {
        button.disabled = !enabled;
    }
}

function haversineDistance(first, second) {
    const toRadians = value => value * Math.PI / 180;
    const earthRadiusKm = 6371;
    const latitudeDelta = toRadians(second.lat - first.lat);
    const longitudeDelta = toRadians(second.lon - first.lon);
    const latitude1 = toRadians(first.lat);
    const latitude2 = toRadians(second.lat);
    const a =
        Math.sin(latitudeDelta / 2) ** 2 +
        Math.cos(latitude1) *
        Math.cos(latitude2) *
        Math.sin(longitudeDelta / 2) ** 2;
    return earthRadiusKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}


function suggestStopOrder(stops) {
    if (stops.length < 3) {
        return [...stops];
    }

    const remaining = [...stops];
    const suggested = [remaining.shift()];

    while (remaining.length) {
        const current = suggested[suggested.length - 1];
        let nearestIndex = 0;
        let nearestDistance = haversineDistance(current, remaining[0]);

        for (let index = 1; index < remaining.length; index += 1) {
            const distance = haversineDistance(current, remaining[index]);
            if (distance < nearestDistance) {
                nearestDistance = distance;
                nearestIndex = index;
            }
        }

        suggested.push(remaining.splice(nearestIndex, 1)[0]);
    }

    return suggested;
}


function clearPlannedRoute() {
    plannedRoute = null;
    setPdfAvailability(false);
    document.getElementById("print-route").replaceChildren();
}


function renderCategoryFilters() {

    const root = document.getElementById("category-filters");

    root.innerHTML = "";

    categories.forEach(category => {

        const button = document.createElement("button");

        button.className =
            "filter-chip" +
            (category === activeCategory ? " active" : "");

        button.textContent = category;

        button.addEventListener("click", () => {

            activeCategory = category;

            renderCategoryFilters();
            renderPlaceList();

        });

        root.appendChild(button);

    });

}


function renderPlaceList() {

    const root = document.getElementById("place-list");

    const search = document
        .getElementById("place-search")
        .value.trim()
        .toLowerCase();

    const places = attractions.filter(place => {

        const categoryMatch =
            activeCategory === "All" ||
            place.category === activeCategory;

        const searchMatch =
            place.name.toLowerCase().includes(search) ||
            place.category.toLowerCase().includes(search);

        return categoryMatch && searchMatch;

    });

    root.innerHTML = "";

    if (!places.length) {
        root.textContent = "No matching attractions.";
        return;
    }

    places.forEach(place => {

        const row = document.createElement("div");
        row.className = "place-item";

        const icon = document.createElement("div");
        icon.className = "place-icon";
        icon.textContent = place.icon;

        const info = document.createElement("div");
        info.className = "place-info";

        const title = document.createElement("strong");
        title.textContent = place.name;

        const description = document.createElement("small");
        description.textContent =
            place.category + " · " + place.desc;

        info.append(title, description);

        const actions = document.createElement("div");
        actions.className = "place-buttons";

        const viewButton = document.createElement("button");
        viewButton.className = "mini";
        viewButton.textContent = "View";

        viewButton.addEventListener("click", () => {
            focusPlace(place.name);
        });

        const addButton = document.createElement("button");
        addButton.className = "mini";

        const alreadyAdded = selectedStops.some(
            p => p.name === place.name
        );

        addButton.textContent = alreadyAdded ? "Added" : "+";
        addButton.disabled = alreadyAdded;

        addButton.addEventListener("click", () => {
            addStop(place.name);
        });

        actions.append(viewButton, addButton);

        row.append(icon, info, actions);

        root.appendChild(row);

    });

}


function renderStops() {

    const root = document.getElementById("route-stops");

    root.innerHTML = "";

    if (!selectedStops.length) {

        root.innerHTML =
            '<span class="muted">Choose attractions above to add stops.</span>';

        return;
    }

    selectedStops.forEach((place, index) => {

        const row = document.createElement("div");
        row.className = "route-stop";

        const label = document.createElement("span");

        label.textContent =
            `${index + 1}. ${place.name}`;

        const removeButton = document.createElement("button");

        removeButton.className = "mini";
        removeButton.textContent = "Remove";

        removeButton.addEventListener("click", () => {

            selectedStops = selectedStops.filter(
                p => p.name !== place.name
            );

            routeLayer.clearLayers();

            document.getElementById("route-result").textContent = "";
            clearPlannedRoute();

            renderStops();
            renderPlaceList();

        });

        row.append(label, removeButton);

        root.appendChild(row);

    });

}


function addStop(name) {

    const place = attractions.find(
        p => p.name === name
    );

    if (!place) return;

    if (!selectedStops.some(p => p.name === name)) {

        selectedStops.push(place);

        routeLayer.clearLayers();

        document.getElementById("route-result").textContent = "";
        clearPlannedRoute();

        renderStops();
        renderPlaceList();

    }

}


function clearRoute() {

    selectedStops = [];

    routeLayer.clearLayers();

    document.getElementById("route-result").textContent = "";
    clearPlannedRoute();

    renderStops();
    renderPlaceList();

}


async function buildRoute() {

    const result = document.getElementById("route-result");
    const button = document.getElementById("build-route");

    if (selectedStops.length < 2) {

        result.textContent =
            "Add at least two attractions to create a route.";

        return;
    }

    clearPlannedRoute();
    routeLayer.clearLayers();
    button.disabled = true;
    selectedStops = suggestStopOrder(selectedStops);
    renderStops();
    renderPlaceList();
    result.textContent = "Finding the suggested walking route...";

    const coordinates = selectedStops
        .map(p => `${p.lon},${p.lat}`)
        .join(";");

    const url =
        `https://routing.openstreetmap.de/routed-foot/route/v1/foot/${coordinates}?overview=full&geometries=geojson&steps=true`;

    try {

        const response = await fetch(url);

        if (!response.ok) {
            throw new Error("Routing service unavailable");
        }

        const data = await response.json();

        if (data.code !== "Ok" || !data.routes?.length) {
            throw new Error("No walking route found");
        }

        const route = data.routes[0];

        routeLayer.clearLayers();

        const line = L.geoJSON(
            route.geometry,
            {
                style: {
                    color: "#b42318",
                    weight: 5,
                    opacity: 0.85
                }
            }
        ).addTo(routeLayer);


        selectedStops.forEach((place, index) => {

            L.marker([place.lat, place.lon])
                .bindPopup(
                    `${index + 1}. ${place.name}`
                )
                .addTo(routeLayer);

        });


        map.fitBounds(
            line.getBounds(),
            { padding: [30, 30] }
        );

        const kilometers = route.distance / 1000;
        const minutes = route.duration / 60;
        const miles = kilometers * 0.621371;
        const end = document.body.dataset.max;
        const endDate = new Date(end + "T00:00:00");
        endDate.setDate(endDate.getDate() - 29);
        const month = String(endDate.getMonth() + 1).padStart(2, "0");
        const day = String(endDate.getDate()).padStart(2, "0");
        const start = `${endDate.getFullYear()}-${month}-${day}`;

        let fareNote = "";
        let taxiEstimate = null;

        try {
            const fareResponse = await fetch(
                `/api/fare?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}&miles=${miles.toFixed(1)}`
            );
            const fare = await fareResponse.json();

            if (fareResponse.ok && fare.trips >= 8) {
                taxiEstimate = {
                    miles: fare.miles,
                    median: Math.round(fare.median),
                    average: Math.round(fare.average),
                    low: Math.round(fare.low_fare),
                    high: Math.round(fare.high_fare),
                    trips: fare.trips,
                };
                fareNote =
                    `30-day average taxi fare: $${taxiEstimate.average} ` +
                    `(median $${taxiEstimate.median}, likely $${taxiEstimate.low}–$${taxiEstimate.high}).`;
            }
        } catch (fareError) {
            console.error(fareError);
        }

        const legRoutes = Array.isArray(route.legs) ? route.legs : [];
        const segmentEstimates = await Promise.all(
            selectedStops.slice(0, -1).map(async (place, index) => {
                const leg = legRoutes[index];
                const segmentMeters = leg?.distance || (
                    haversineDistance(place, selectedStops[index + 1]) * 1000
                );
                const segmentKm = segmentMeters / 1000;
                const segmentMiles = segmentKm * 0.621371;

                let averageFare = null;
                let fareRange = null;
                let comparableTrips = 0;

                try {
                    const segmentResponse = await fetch(
                        `/api/fare?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}&miles=${segmentMiles.toFixed(1)}`
                    );
                    const fare = await segmentResponse.json();
                    if (segmentResponse.ok && fare.trips >= 8) {
                        averageFare = Math.round(fare.average);
                        fareRange = `$${Math.round(fare.low_fare)}–$${Math.round(fare.high_fare)}`;
                        comparableTrips = fare.trips;
                    }
                } catch (segmentError) {
                    console.error(segmentError);
                }

                return {
                    from: place.name,
                    to: selectedStops[index + 1].name,
                    km: segmentKm,
                    miles: segmentMiles,
                    averageFare,
                    fareRange,
                    comparableTrips,
                };
            })
        );

        const distanceText = `${kilometers.toFixed(1)} km / ${(kilometers * 0.621371).toFixed(1)} mi`;
        const durationText = `About ${Math.round(minutes)} minutes walking`;

        result.innerHTML = "";

        const walking = document.createElement("div");
        walking.className = "route-summary-item";
        walking.innerHTML =
            `<span>Walking</span><strong>${distanceText}</strong><small>${durationText}</small>`;
        result.appendChild(walking);

        const taxi = document.createElement("div");
        taxi.className = "route-summary-item";
        if (taxiEstimate) {
            taxi.innerHTML =
                `<span>Taxi alternative</span>` +
                `<strong>Avg $${taxiEstimate.average}</strong>` +
                `<small>Median $${taxiEstimate.median} · $${taxiEstimate.low}–$${taxiEstimate.high} · ${taxiEstimate.miles} mi · 30 days</small>`;
        } else {
            taxi.innerHTML =
                `<span>Taxi alternative</span>` +
                `<strong>Unavailable</strong>` +
                `<small>No comparable rides in this period</small>`;
        }
        result.appendChild(taxi);

        const segments = document.createElement("div");
        segments.className = "route-segments";

        segmentEstimates.forEach((segment, index) => {
            const card = document.createElement("article");
            card.className = "route-segment";

            const title = document.createElement("strong");
            title.textContent = `${index + 1}. ${segment.from} → ${segment.to}`;

            const details = document.createElement("span");
            if (segment.averageFare !== null) {
                details.textContent =
                    `${segment.km.toFixed(1)} km / ${segment.miles.toFixed(1)} mi · ` +
                    `Avg $${segment.averageFare} · Range ${segment.fareRange} · 30 days`;
            } else {
                details.textContent =
                    `${segment.km.toFixed(1)} km / ${segment.miles.toFixed(1)} mi · ` +
                    `No 30-day fare estimate`;
            }

            card.append(title, details);
            segments.appendChild(card);
        });

        result.appendChild(segments);

        plannedRoute = {
            distanceText,
            durationText,
            fareText: fareNote.trim(),
            taxiEstimate,
            segmentEstimates,
            generatedAt: new Date().toLocaleString(),
        };

        renderPrintableRoute();
        setPdfAvailability(true);
        button.disabled = false;

    } catch (error) {

        console.error(error);

        result.textContent =
            error.message +
            ". Try again later.";
        button.disabled = false;

    }

}


document.getElementById("place-search")
    .addEventListener("input", renderPlaceList);

document.getElementById("build-route")
    .addEventListener("click", buildRoute);

document.getElementById("clear-route")
    .addEventListener("click", clearRoute);


function renderPrintableRoute() {
    const root = document.getElementById("print-route");
    root.replaceChildren();

    const title = document.createElement("h1");
    title.textContent = "Chicago walking itinerary";
    root.appendChild(title);

    const date = document.createElement("p");
    date.className = "print-route-date";
    date.textContent =
        `Suggested walking order prepared ${plannedRoute.generatedAt} · ${plannedRoute.distanceText} · ${plannedRoute.durationText}`;
    root.appendChild(date);

    const list = document.createElement("ol");
    list.className = "print-route-list";

    selectedStops.forEach(place => {
        const item = document.createElement("li");

        const name = document.createElement("strong");
        name.textContent = place.name;

        const detail = document.createElement("span");
        detail.textContent = `${place.category} · ${place.desc}`;

        item.append(name, detail);
        list.appendChild(item);
    });

    root.appendChild(list);

    if (plannedRoute.fareText) {
        const fare = document.createElement("p");
        fare.className = "print-route-fare";
        fare.textContent = plannedRoute.fareText;
        root.appendChild(fare);
    }

    if (plannedRoute.segmentEstimates?.length) {
        const segmentsTitle = document.createElement("h2");
        segmentsTitle.textContent = "Stops and taxi fares";
        root.appendChild(segmentsTitle);

        const segments = document.createElement("ol");
        segments.className = "print-route-segments";

        plannedRoute.segmentEstimates.forEach(segment => {
            const item = document.createElement("li");
            item.textContent =
                `${segment.from} → ${segment.to}: ` +
                `${segment.km.toFixed(1)} km / ${segment.miles.toFixed(1)} mi`;

            if (segment.averageFare !== null) {
                item.textContent +=
                    ` · 30-day average taxi fare $${segment.averageFare}` +
                    ` (range ${segment.fareRange})`;
            } else {
                item.textContent += " · no 30-day fare estimate";
            }
            segments.appendChild(item);
        });

        root.appendChild(segments);
    }
}


function saveRoutePdf() {
    if (!plannedRoute || selectedStops.length < 2) {
        document.getElementById("route-result").textContent =
            "Plan the route before saving it.";
        return;
    }

    document.body.classList.add("printing-route");
    window.print();
    window.addEventListener(
        "afterprint",
        () => document.body.classList.remove("printing-route"),
        { once: true }
    );
}


document.getElementById("save-route-pdf")
    .addEventListener("click", saveRoutePdf);


renderCategoryFilters();
renderPlaceList();
renderStops();
