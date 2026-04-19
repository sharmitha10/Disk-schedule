// --- DOM Elements ---
const form = document.getElementById('simulator-form');
const errorMsg = document.getElementById('error-message');
const resultsContainer = document.getElementById('results-container');
const comparisonGrid = document.getElementById('comparison-grid');
const chartSelector = document.getElementById('chart-selector');
const bestAlgoName = document.getElementById('best-algo-name');
const bestAlgoSeek = document.getElementById('best-algo-seek');
const loadTestBtn = document.getElementById('load-test-btn');
const ctx = document.getElementById('movementChart').getContext('2d');

let movementChart = null;
let currentResults = [];

// --- Events ---
form.addEventListener('submit', (e) => {
    e.preventDefault();
    errorMsg.style.display = 'none';
    
    try {
        const inputs = getInputs();
        runSimulation(inputs);
    } catch (error) {
        errorMsg.textContent = error.message;
        errorMsg.style.display = 'block';
    }
});

loadTestBtn.addEventListener('click', () => {
    document.getElementById('requests').value = "82, 170, 43, 140, 24, 16, 190";
    document.getElementById('initialHead').value = "50";
    document.getElementById('diskSize').value = "200";
    document.querySelector('input[name="direction"][value="right"]').checked = true;
    errorMsg.style.display = 'none';
    
    // Auto run test case
    const inputs = getInputs();
    runSimulation(inputs);
});

// --- Input Parsing & Validation ---
function getInputs() {
    const requestsStr = document.getElementById('requests').value;
    const initialHead = parseInt(document.getElementById('initialHead').value);
    const diskSize = parseInt(document.getElementById('diskSize').value);
    const direction = document.querySelector('input[name="direction"]:checked').value;

    if (!requestsStr.trim()) throw new Error("Please enter patient record requests.");
    
    const rawRequests = requestsStr.split(',').map(s => s.trim());
    if (rawRequests.some(s => s === '' || isNaN(s))) {
        throw new Error("Invalid requests format. Please use comma-separated integers.");
    }
    
    const requests = rawRequests.map(Number);
    
    if (isNaN(initialHead) || isNaN(diskSize)) {
        throw new Error("Please fill in all numeric fields.");
    }

    if (diskSize <= 0) {
        throw new Error("Disk size must be greater than 0.");
    }

    const maxTrack = diskSize - 1;
    if (initialHead < 0 || initialHead > maxTrack) {
        throw new Error(`Initial head must be between 0 and ${maxTrack}.`);
    }

    const outOfBounds = requests.filter(r => r < 0 || r > maxTrack);
    if (outOfBounds.length > 0) {
        throw new Error(`The following requests are out of bounds (0-${maxTrack}): ${outOfBounds.join(', ')}`);
    }

    return { requests, initialHead, diskSize, maxTrack, direction };
}

// --- Helper Functions ---
function calculateSeekTime(sequence) {
    let seekTime = 0;
    for (let i = 0; i < sequence.length - 1; i++) {
        seekTime += Math.abs(sequence[i] - sequence[i + 1]);
    }
    return seekTime;
}

// --- Algorithms ---

function simulateFCFS(requests, initialHead) {
    const sequence = [initialHead, ...requests];
    return { id: 'fcfs', name: "FCFS", sequence, seekTime: calculateSeekTime(sequence) };
}

function simulateSSTF(requests, initialHead) {
    let sequence = [initialHead];
    let unvisited = [...requests];
    let current = initialHead;

    while (unvisited.length > 0) {
        let closestIndex = 0;
        let minDiff = Math.abs(current - unvisited[0]);
        for (let i = 1; i < unvisited.length; i++) {
            let diff = Math.abs(current - unvisited[i]);
            if (diff < minDiff) {
                minDiff = diff;
                closestIndex = i;
            }
        }
        current = unvisited[closestIndex];
        sequence.push(current);
        unvisited.splice(closestIndex, 1);
    }
    return { id: 'sstf', name: "SSTF", sequence, seekTime: calculateSeekTime(sequence) };
}

function simulateSCAN(requests, initialHead, maxTrack, direction) {
    let sequence = [initialHead];
    let left = requests.filter(r => r < initialHead).sort((a, b) => a - b);
    let right = requests.filter(r => r >= initialHead).sort((a, b) => a - b);

    if (direction === "left") {
        for (let i = left.length - 1; i >= 0; i--) sequence.push(left[i]);
        if (sequence[sequence.length - 1] !== 0) sequence.push(0); // Go to 0
        for (let i = 0; i < right.length; i++) sequence.push(right[i]); // Reverse up
    } else {
        for (let i = 0; i < right.length; i++) sequence.push(right[i]);
        if (sequence[sequence.length - 1] !== maxTrack) sequence.push(maxTrack); // Go to Max
        for (let i = left.length - 1; i >= 0; i--) sequence.push(left[i]); // Reverse down
    }
    return { id: 'scan', name: "SCAN", sequence, seekTime: calculateSeekTime(sequence) };
}

function simulateCSCAN(requests, initialHead, maxTrack, direction) {
    let sequence = [initialHead];
    let left = requests.filter(r => r < initialHead).sort((a, b) => a - b);
    let right = requests.filter(r => r >= initialHead).sort((a, b) => a - b);

    if (direction === "left") {
        for (let i = left.length - 1; i >= 0; i--) sequence.push(left[i]);
        if (sequence[sequence.length - 1] !== 0) sequence.push(0);
        if (right.length > 0) {
            sequence.push(maxTrack); // Jump
            for (let i = right.length - 1; i >= 0; i--) sequence.push(right[i]); // Continue down
        }
    } else {
        for (let i = 0; i < right.length; i++) sequence.push(right[i]);
        if (sequence[sequence.length - 1] !== maxTrack) sequence.push(maxTrack);
        if (left.length > 0) {
            sequence.push(0); // Jump
            for (let i = 0; i < left.length; i++) sequence.push(left[i]); // Continue up
        }
    }
    return { id: 'cscan', name: "C-SCAN", sequence, seekTime: calculateSeekTime(sequence) };
}

function simulateLOOK(requests, initialHead, direction) {
    let sequence = [initialHead];
    let left = requests.filter(r => r < initialHead).sort((a, b) => a - b);
    let right = requests.filter(r => r >= initialHead).sort((a, b) => a - b);

    if (direction === "left") {
        for (let i = left.length - 1; i >= 0; i--) sequence.push(left[i]);
        for (let i = 0; i < right.length; i++) sequence.push(right[i]);
    } else {
        for (let i = 0; i < right.length; i++) sequence.push(right[i]);
        for (let i = left.length - 1; i >= 0; i--) sequence.push(left[i]);
    }
    return { id: 'look', name: "LOOK", sequence, seekTime: calculateSeekTime(sequence) };
}

function simulateCLOOK(requests, initialHead, direction) {
    let sequence = [initialHead];
    let left = requests.filter(r => r < initialHead).sort((a, b) => a - b);
    let right = requests.filter(r => r >= initialHead).sort((a, b) => a - b);

    if (direction === "left") {
        for (let i = left.length - 1; i >= 0; i--) sequence.push(left[i]);
        if (right.length > 0) {
            for (let i = right.length - 1; i >= 0; i--) sequence.push(right[i]); // Jump to largest & continue down
        }
    } else {
        for (let i = 0; i < right.length; i++) sequence.push(right[i]);
        if (left.length > 0) {
            for (let i = 0; i < left.length; i++) sequence.push(left[i]); // Jump to smallest & continue up
        }
    }
    return { id: 'clook', name: "C-LOOK", sequence, seekTime: calculateSeekTime(sequence) };
}

// --- Main Simulation Runner ---
function runSimulation(inputs) {
    const { requests, initialHead, maxTrack, direction } = inputs;
    
    currentResults = [
        simulateFCFS(requests, initialHead),
        simulateSSTF(requests, initialHead),
        simulateSCAN(requests, initialHead, maxTrack, direction),
        simulateCSCAN(requests, initialHead, maxTrack, direction),
        simulateLOOK(requests, initialHead, direction),
        simulateCLOOK(requests, initialHead, direction)
    ];

    // Find Best Algorithm
    currentResults.sort((a, b) => a.seekTime - b.seekTime);
    const bestAlgo = currentResults[0];

    // Update UI
    bestAlgoName.textContent = bestAlgo.name;
    bestAlgoSeek.textContent = `${bestAlgo.seekTime} tracks`;

    renderComparisonGrid(currentResults, bestAlgo.id);
    renderChartSelectors(currentResults);
    
    // Draw chart for the best algorithm initially
    drawChart(bestAlgo, maxTrack);

    resultsContainer.style.display = 'block';
    
    // Smooth scroll to results
    setTimeout(() => {
        resultsContainer.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 100);
}

// --- UI Renderers ---
function renderComparisonGrid(results, bestId) {
    comparisonGrid.innerHTML = '';
    
    // Sort original display order logically if needed, but showing best first is fine.
    // Let's keep them in the sorted order (Best to Worst).
    results.forEach(res => {
        const card = document.createElement('div');
        card.className = `algo-card ${res.id === bestId ? 'is-best' : ''}`;
        card.innerHTML = `
            <div class="algo-card-header">
                <h3 class="algo-name">${res.name}</h3>
                <span class="algo-seek">${res.seekTime}</span>
            </div>
            <div class="algo-label">Total Seek Time</div>
            <div class="algo-sequence" title="${res.sequence.join(' → ')}">
                <strong>Path:</strong> ${res.sequence.join(' → ')}
            </div>
        `;
        
        // Make card clickable to view chart
        card.addEventListener('click', () => {
            const maxTrack = currentResults.length > 0 ? getInputs().maxTrack : 199; // fallback
            // Update active selector button visually
            document.querySelectorAll('.chart-btn').forEach(btn => btn.classList.remove('active'));
            const btn = document.querySelector(`.chart-btn[data-id="${res.id}"]`);
            if(btn) btn.classList.add('active');
            
            drawChart(res, maxTrack);
            document.querySelector('.chart-wrapper').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        });
        
        comparisonGrid.appendChild(card);
    });
}

function renderChartSelectors(results) {
    chartSelector.innerHTML = '';
    const maxTrack = getInputs().maxTrack;
    
    results.forEach((res, index) => {
        const btn = document.createElement('button');
        btn.className = `chart-btn ${index === 0 ? 'active' : ''}`; // first is best
        btn.textContent = res.name;
        btn.dataset.id = res.id;
        
        btn.addEventListener('click', () => {
            document.querySelectorAll('.chart-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            drawChart(res, maxTrack);
        });
        
        chartSelector.appendChild(btn);
    });
}

// --- Chart.js Integration ---
Chart.defaults.color = '#94a3b8';
Chart.defaults.font.family = "'Outfit', sans-serif";

function drawChart(algoData, maxTrack) {
    if (movementChart) {
        movementChart.destroy();
    }

    const { sequence, name } = algoData;
    const labels = sequence.map((_, index) => `Step ${index}`);
    
    const data = {
        labels: labels,
        datasets: [{
            label: `${name} Head Movement`,
            data: sequence,
            borderColor: '#0ea5e9',
            backgroundColor: 'rgba(14, 165, 233, 0.2)',
            pointBackgroundColor: '#10b981',
            pointBorderColor: '#ffffff',
            pointRadius: 5,
            pointHoverRadius: 8,
            borderWidth: 2,
            tension: 0, // Straight lines
            stepped: false
        }]
    };

    const config = {
        type: 'line',
        data: data,
        options: {
            responsive: true,
            maintainAspectRatio: false,
            layout: {
                padding: { top: 20, right: 20, bottom: 20, left: 10 }
            },
            plugins: {
                legend: {
                    display: false
                },
                tooltip: {
                    backgroundColor: 'rgba(15, 23, 42, 0.9)',
                    titleFont: { size: 14, family: "'Outfit', sans-serif" },
                    bodyFont: { size: 14, weight: 'bold' },
                    padding: 12,
                    displayColors: false,
                    callbacks: {
                        label: function(context) {
                            return `Track: ${context.parsed.y}`;
                        }
                    }
                }
            },
            scales: {
                x: {
                    title: {
                        display: true,
                        text: 'Sequence Step',
                        color: '#94a3b8'
                    },
                    grid: {
                        color: 'rgba(255, 255, 255, 0.05)'
                    }
                },
                y: {
                    title: {
                        display: true,
                        text: 'Track Number',
                        color: '#94a3b8'
                    },
                    reverse: true, // 0 at the top
                    min: 0,
                    max: maxTrack,
                    grid: {
                        color: 'rgba(255, 255, 255, 0.05)'
                    }
                }
            },
            animation: {
                duration: 1500,
                easing: 'easeInOutQuart'
            }
        }
    };

    movementChart = new Chart(ctx, config);
}
