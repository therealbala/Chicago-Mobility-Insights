
const formatNumber = value =>
    Number(value || 0).toLocaleString();

const formatCompactNumber = value => {
    const number = Number(value || 0);
    if (number >= 1_000_000) {
        return `${(number / 1_000_000).toFixed(number >= 10_000_000 ? 1 : 2).replace(/\.0+$/, "").replace(/(\.\d)0$/, "$1")}M`;
    }
    if (number >= 1_000) {
        const decimals = number >= 100_000 ? 1 : number >= 10_000 ? 1 : 2;
        return `${(number / 1_000).toFixed(decimals).replace(/\.0+$/, "").replace(/(\.\d)0$/, "$1")}K`;
    }
    return number.toLocaleString();
};

const formatCompactMoney = value =>
    `$${formatCompactNumber(value)}`;

const formatDecimal = value =>
    Number(value || 0).toLocaleString(
        undefined,
        { maximumFractionDigits: 2 }
    );

const formatMoney = value =>
    Number(value || 0).toLocaleString(
        undefined,
        { style: "currency", currency: "USD", maximumFractionDigits: 0 }
    );

const formatMoneyExact = value =>
    Number(value || 0).toLocaleString(
        undefined,
        { style: "currency", currency: "USD", minimumFractionDigits: 2 }
    );

const chartInstances = new Map();


function createChart(id, config) {
    const existing = chartInstances.get(id);
    if (existing) {
        existing.destroy();
    }

    const canvas = document.getElementById(id);
    const wrapper = canvas.parentElement;
    const width = Math.max(wrapper.clientWidth, 320);
    canvas.style.width = "100%";
    canvas.style.height = "280px";
    canvas.style.maxHeight = "280px";
    canvas.width = width;
    canvas.height = 280;

    config.options = {
        ...(config.options || {}),
        responsive: false,
        maintainAspectRatio: false
    };

    const chart = new Chart(canvas, config);
    chartInstances.set(id, chart);
}


function renderInsights(items) {
    const root = document.getElementById("insight-grid");
    root.replaceChildren();

    (items || []).forEach((item, index) => {
        const card = document.createElement("article");
        card.className = "insight";
        card.style.setProperty("--delay", `${index * 90}ms`);

        const title = document.createElement("span");
        title.textContent = item.title;

        const value = document.createElement("strong");
        value.textContent = item.value;

        const note = document.createElement("p");
        note.textContent = item.note;

        card.append(title, value, note);
        root.appendChild(card);
    });
}


function drawDashboardCharts(data) {
    if (typeof Chart === "undefined") {
        throw new Error("Chart.js could not be loaded.");
    }

    Chart.defaults.font.family =
        "DM Sans, Segoe UI, system-ui, sans-serif";
    Chart.defaults.font.size = 11;
    Chart.defaults.color = "#667188";

    const hourlyLabels = data.hourly.map(
        x => String(x.hour).padStart(2, "0") + ":00"
    );

    createChart("chart-hourly", {
        type: "line",
        data: {
            labels: hourlyLabels,
            datasets: [{
                label: "Pickup trips",
                data: data.hourly.map(x => x.trips),
                borderColor: "#ff6b5e",
                backgroundColor: "rgba(255, 107, 94, 0.10)",
                borderWidth: 2,
                pointRadius: 2,
                pointHoverRadius: 4,
                pointBackgroundColor: "#ffffff",
                pointBorderColor: "#ff6b5e",
                fill: true,
                tension: 0.38,
                cubicInterpolationMode: "monotone"
            }]
        },
        options: {
            responsive: false,
            maintainAspectRatio: false,
            animation: {
                duration: 900,
                easing: "easeOutQuart"
            },
            interaction: {
                intersect: false,
                mode: "index"
            },
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: "#15233a",
                    titleFont: { weight: "600" },
                    padding: 10,
                    cornerRadius: 8,
                    displayColors: false
                }
            },
            scales: {
                x: {
                    grid: { display: false },
                    border: { display: false },
                    ticks: {
                        maxRotation: 0,
                        callback: (value, index) =>
                            index % 3 === 0 ? hourlyLabels[index] : ""
                    }
                },
                y: {
                    beginAtZero: true,
                    border: { display: false },
                    grid: { color: "#ececec" },
                    ticks: {
                        callback: value => formatCompactNumber(value)
                    }
                }
            }
        }
    });

    createChart("chart-areas", {
        type: "bar",
        data: {
            labels: data.areas.map(x => x.name),
            datasets: [{
                label: "Pickup trips",
                data: data.areas.map(x => x.value),
                backgroundColor: "#15233a",
                borderWidth: 0,
                borderRadius: 0,
                barPercentage: 0.72,
                categoryPercentage: 0.8
            }]
        },
        options: {
            indexAxis: "y",
            responsive: false,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: "#15233a",
                    padding: 10,
                    cornerRadius: 0
                }
            },
            scales: {
                x: {
                    beginAtZero: true,
                    border: { display: false },
                    grid: { color: "#ececec" },
                    ticks: {
                        callback: value => formatCompactNumber(value)
                    }
                },
                y: {
                    border: { display: false },
                    grid: { display: false }
                }
            }
        }
    });

    const weekdayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const weekdayMap = new Map(data.weekdays.map(x => [x.day, x.trips]));
    createChart("chart-weekday", {
        type: "bar",
        data: {
            labels: weekdayNames,
            datasets: [{
                label: "Trips",
                data: weekdayNames.map((_, index) => weekdayMap.get(index) || 0),
                backgroundColor: "#15233a",
                borderWidth: 0,
                borderRadius: 0
            }]
        },
        options: {
            responsive: false,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                x: { grid: { display: false }, border: { display: false } },
                y: {
                    beginAtZero: true,
                    grid: { color: "#ececec" },
                    border: { display: false },
                    ticks: { callback: value => formatCompactNumber(value) }
                }
            }
        }
    });

    createChart("chart-payments", {
        type: "doughnut",
        data: {
            labels: data.payments.map(x => x.name),
            datasets: [{
                data: data.payments.map(x => x.value),
                backgroundColor: ["#15233a", "#ff6b5e", "#1eb8c9", "#55c5a3", "#f4b95f", "#abb5c7"],
                borderWidth: 2,
                borderColor: "#ffffff"
            }]
        },
        options: {
            responsive: false,
            maintainAspectRatio: false,
            cutout: "58%",
            plugins: {
                legend: { position: "bottom", labels: { boxWidth: 10, boxHeight: 10, padding: 12 } }
            }
        }
    });

    createChart("chart-monthly", {
        type: "line",
        data: {
            labels: data.monthly.map(x => x.name),
            datasets: [{
                label: "Trips",
                data: data.monthly.map(x => x.value),
                borderColor: "#15233a",
                backgroundColor: "rgba(30, 184, 201, 0.08)",
                borderWidth: 2,
                pointRadius: 3,
                pointBackgroundColor: "#ffffff",
                pointBorderColor: "#15233a",
                fill: true,
                tension: 0.35
            }]
        },
        options: {
            responsive: false,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                x: { grid: { display: false }, border: { display: false } },
                y: {
                    beginAtZero: true,
                    grid: { color: "#ececec" },
                    border: { display: false },
                    ticks: { callback: value => formatCompactNumber(value) }
                }
            }
        }
    });

    createChart("chart-companies", {
        type: "bar",
        data: {
            labels: data.companies.map(x => x.name),
            datasets: [{
                label: "Trips",
                data: data.companies.map(x => x.value),
                backgroundColor: "#55c5a3",
                borderWidth: 0,
                borderRadius: 0
            }]
        },
        options: {
            indexAxis: "y",
            responsive: false,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                x: {
                    beginAtZero: true,
                    grid: { color: "#ececec" },
                    border: { display: false },
                    ticks: { callback: value => formatCompactNumber(value) }
                },
                y: { grid: { display: false }, border: { display: false } }
            }
        }
    });
}


async function loadDashboard() {

    const start = document.getElementById("start").value;
    const end = document.getElementById("end").value;

    const button = document.getElementById("apply");

    if (!start || !end || start > end) {
        document.getElementById("app-status").textContent =
            "Choose a valid date range";
        return;
    }

    button.disabled = true;

    document.getElementById("app-status").textContent =
        "Loading taxi data...";

    try {

        const response = await fetch(
            `/api/dashboard?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Could not load data");
        }

        const kpi = data.kpi;
        document.getElementById("report-trips").textContent =
            formatCompactNumber(kpi.trips);
        document.getElementById("report-trips").title =
            formatNumber(kpi.trips);
        document.getElementById("report-taxis").textContent =
            `${formatNumber(kpi.taxis)} unique taxis`;
        document.getElementById("report-fare").textContent =
            formatMoney(kpi.avg_fare);
        document.getElementById("report-median").textContent =
            `Median fare ${formatMoney(kpi.median_fare)}`;
        document.getElementById("report-distance").textContent =
            `${formatDecimal(kpi.avg_miles)} mi`;
        document.getElementById("report-duration").textContent =
            `Average ${formatDecimal(kpi.avg_seconds / 60)} min`;
        document.getElementById("report-revenue").textContent =
            formatCompactMoney(kpi.revenue);
        document.getElementById("report-revenue").title =
            formatMoney(kpi.revenue);
        document.getElementById("report-miles").textContent =
            `${formatCompactNumber(kpi.miles)} recorded miles`;
        document.getElementById("report-miles").title =
            `${formatDecimal(kpi.miles)} recorded miles`;

        renderInsights(data.insights);
        drawDashboardCharts(data);
        renderHotspots(data.hotspots);

        const files = data.meta ? data.meta.files : 0;
        document.getElementById("app-status").textContent =
            formatCompactNumber(data.kpi.trips) + " trips · " + formatNumber(files) + " files";
        const dateHint = document.getElementById("date-hint");
        if (dateHint) {
            dateHint.textContent = start + " → " + end;
        }

    } catch (error) {

        console.error(error);

        document.getElementById("app-status").textContent =
            error.message;

    } finally {

        button.disabled = false;

    }

}


function applyPreset(days) {
    const min = document.body.dataset.min;
    const max = document.body.dataset.max;
    const end = document.getElementById("end");
    const start = document.getElementById("start");

    end.value = max;

    if (!days) {
        start.value = min;
    } else {
        const endDate = new Date(max + "T00:00:00");
        endDate.setDate(endDate.getDate() - (days - 1));
        const month = String(endDate.getMonth() + 1).padStart(2, "0");
        const day = String(endDate.getDate()).padStart(2, "0");
        const iso = `${endDate.getFullYear()}-${month}-${day}`;
        start.value = iso < min ? min : iso;
    }

    document.querySelectorAll(".preset").forEach(button => {
        button.classList.toggle("active", Number(button.dataset.days) === days);
    });

    loadDashboard();
}


document.getElementById("apply")
    .addEventListener("click", () => {
        document.querySelectorAll(".preset").forEach(button => {
            button.classList.remove("active");
        });
        loadDashboard();
    });

document.querySelectorAll(".preset").forEach(button => {
    button.addEventListener("click", () => {
        applyPreset(Number(button.dataset.days));
    });
});


async function estimateFare() {
    const milesInput = document.getElementById("fare-miles");
    const result = document.getElementById("fare-result");
    const button = document.getElementById("estimate-fare");
    const miles = Number(milesInput.value);
    const start = document.getElementById("start").value;
    const end = document.getElementById("end").value;

    if (!Number.isFinite(miles) || miles < 0.2 || miles > 40) {
        result.textContent = "Enter a distance between 0.2 and 40 miles.";
        return;
    }

    button.disabled = true;
    result.textContent = "Checking historical taxi fares...";

    try {
        const response = await fetch(
            `/api/fare?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}&miles=${miles.toFixed(1)}`
        );
        const fare = await response.json();

        if (!response.ok) {
            throw new Error(fare.error || "Could not estimate fare");
        }

        if (!fare.trips) {
            result.textContent =
                `No comparable ${fare.miles}-mile rides were found in this period.`;
            return;
        }

        result.innerHTML =
            `<strong>Typical fare: ${formatMoney(fare.median)}</strong>` +
            `<span>${formatNumber(fare.trips)} comparable rides</span>` +
            `<span>Likely range: ${formatMoney(fare.low_fare)}–${formatMoney(fare.high_fare)}</span>`;
    } catch (error) {
        result.textContent = error.message;
    } finally {
        button.disabled = false;
    }
}

document.getElementById("estimate-fare")
    .addEventListener("click", estimateFare);

document.getElementById("fare-miles")
    .addEventListener("keydown", event => {
        if (event.key === "Enter") {
            estimateFare();
        }
    });


window.addEventListener("load", () => {

    loadDashboard();

    setTimeout(() => {
        map.invalidateSize();
    }, 300);

});
