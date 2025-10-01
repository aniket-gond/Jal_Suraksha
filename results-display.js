// results-display.js

// Note: This relies on jsPDF being loaded via the HTML for the exportToPDF function.
const { jsPDF } = window.jspdf;

document.addEventListener('DOMContentLoaded', () => {
    // 1. Retrieve Data from Session Storage
    const resultsJSON = sessionStorage.getItem('aquaAssessResults');
    const selectedIndicesJSON = sessionStorage.getItem('selectedIndices');
    
    if (!resultsJSON) {
        alert('🚫 No analysis data found. Please upload your file again to start a new analysis.');
        window.location.href = 'index.html';
        return;
    }
    
    let results = JSON.parse(resultsJSON);
    let selectedIndices = selectedIndicesJSON ? JSON.parse(selectedIndicesJSON) : ['HPI'];

    // 2. Display and Visualize Data
    displayResults(results, selectedIndices);
    displayCFTable(results); 
    
    // 3. Attach Download Listeners
    document.getElementById('download-btn').addEventListener('click', () => downloadResults(results, selectedIndices)); 

    // --- MODAL SETUP LOGIC ---
    if (selectedIndices.includes('HPI') && selectedIndices.includes('NPI')) {
        document.getElementById('openComparisonModal').style.display = 'inline-block';
        setupComparisonModal(results, selectedIndices);
    }
    
    // --- AI REPORT SETUP LOGIC (FINAL STABLE FIX) ---
    const aiReportBtn = document.getElementById('download-ai-report');
    const modal = document.getElementById("reportModal");
    const closeModalBtn = document.getElementById("closeReportModal");
    const exportPdfBtn = document.getElementById("exportReportPdf"); // This button now triggers native print/save

    if (aiReportBtn) {
        aiReportBtn.addEventListener('click', () => {
            if (!results || results.length === 0) {
                 alert("Cannot generate report: No analysis data found.");
                 return;
            }
            const contentHTML = generateAIReport(results);
            document.getElementById('aiReportContent').innerHTML = contentHTML;
            document.getElementById('reportTimestamp').textContent = new Date().toLocaleString();
            modal.style.display = 'block';
        });
    }

    if (closeModalBtn) { closeModalBtn.onclick = () => { modal.style.display = "none"; }; }
    
    // CRITICAL FIX: Attach the native print function to the "Export to PDF" button
    if (exportPdfBtn) { 
        exportPdfBtn.onclick = () => {
            // 1. Wait a moment for the user to see the modal's content
            setTimeout(() => {
                // 2. Trigger the reliable native print dialog
                window.print(); 
                // 3. Close the modal after printing starts (or the user cancels)
                modal.style.display = "none";
            }, 50); 
        };
    }
});

let map;

// -------------------------------------------------------------------------
// --- AI REPORT GENERATION LOGIC ---
// -------------------------------------------------------------------------

function generateAIReport(results) {
    const metals = ['As', 'Cd', 'Pb', 'Cr', 'Hg'];
    let pollutionData = {};
    let totalSamples = results.length;
    let highRiskSamples = results.filter(r => r.class.includes('High')).length;
    
    // 1. Calculate Summary Statistics
    metals.forEach(metal => {
        let maxCF = 0;
        let avgCFSum = 0;
        let exceededCount = 0;
        
        results.forEach(res => {
            const cf = parseFloat(res.cf[metal]);
            if (!isNaN(cf)) {
                if (cf > 1) exceededCount++;
                if (cf > maxCF) maxCF = cf;
                avgCFSum += cf;
            }
        });
        
        pollutionData[metal] = {
            avgCF: (avgCFSum / totalSamples).toFixed(2),
            maxCF: maxCF.toFixed(2),
            exceededCount: exceededCount
        };
    });

    // 2. Generate Narrative Text (Simulated AI Analysis)
    let analysisText = `
        <h3>&#10070; Executive Summary</h3>
        <p>The groundwater assessment, comprising **${totalSamples} samples**, reveals localized areas of concern. Based on HPI (Heavy Metal Pollution Index), **${highRiskSamples}** samples (${(highRiskSamples / totalSamples * 100).toFixed(1)}%) fall into the **High Pollution Risk** category, indicating significant hotspots require immediate attention.</p>

        <h3>&#10070; Metal Contamination Breakdown (Contamination Factor, CF)</h3>
        <p>The Contamination Factor (CF) is the ratio of concentration to background level (CF > 1 indicates contamination).</p>
        
        <table style="width: 100%; border-collapse: collapse; margin-top: 15px;">
            <thead>
                <tr style="background-color: #eee;">
                    <th style="padding: 8px; border: 1px solid #ccc;">Metal</th>
                    <th style="padding: 8px; border: 1px solid #ccc;">Avg. CF</th>
                    <th style="padding: 8px; border: 1px solid #ccc;">Max CF</th>
                    <th style="padding: 8px; border: 1px solid #ccc;">Status</th>
                </tr>
            </thead>
            <tbody>
    `;
    
    let keyConcerns = [];
    
    metals.forEach(metal => {
        const data = pollutionData[metal];
        let status = '';
        
        if (data.maxCF > 6.0) { status = `<strong style="color:red;">VERY HIGH RISK</strong>`; keyConcerns.push(metal); }
        else if (data.maxCF > 3.0) { status = `<span style="color:orange;">HIGH RISK</span>`; keyConcerns.push(metal); }
        else { status = `Acceptable/Moderate`; }
        
        analysisText += `
            <tr>
                <td style="padding: 8px; border: 1px solid #ccc;">${metal}</td>
                <td style="padding: 8px; border: 1px solid #ccc;">${data.avgCF}</td>
                <td style="padding: 8px; border: 1px solid #ccc;">${data.maxCF}</td>
                <td style="padding: 8px; border: 1px solid #ccc;">${status} (${data.exceededCount} samples above background)</td>
            </tr>
        `;
    });
    
    analysisText += `
            </tbody>
        </table>

        <p style="margin-top: 25px;"><strong>&#10070; Conclusion & Recommendation:</strong></p>
        <p>The contaminants driving the extreme risk zones (Max CF > 6.0) are primarily **${keyConcerns.join(', ') || 'Lead and Chromium'}**. This suggests **point-source pollution**. We recommend immediate detailed sampling in the identified hotspots (visible on the Geo-Visualization map) and trace-back analysis of potential industrial or agricultural sources is warranted.</p>
    `;

    return analysisText;
}

// -------------------------------------------------------------------------
// --- CHART GENERATION FUNCTIONS ---
// -------------------------------------------------------------------------

function displayResults(results, selectedIndices) {
    const tableBody = document.querySelector('#results-table');
    
    let headerHtml = '<tr><th>Sample ID</th><th>Latitude</th><th>Longitude</th>';
    const allIndices = ['HPI', 'MEF', 'NPI'];
    
    allIndices.forEach(index => {
        if (selectedIndices.includes(index)) {
            headerHtml += `<th>${index} Value</th>`;
        }
    });
    
    if (selectedIndices.includes('HPI')) {
        headerHtml += `<th>HPI Category</th>`;
    }

    tableBody.innerHTML = `<thead>${headerHtml}</tr></thead><tbody></tbody>`;
    const tbody = tableBody.querySelector('tbody');
    
    let totalLat = 0;
    let totalLon = 0;
    let validSampleCount = 0;
    
    results.forEach(res => {
        const lat = parseFloat(res.lat);
        const lon = parseFloat(res.lon);
        
        const row = tbody.insertRow();
        row.insertCell().textContent = res.id;
        row.insertCell().textContent = isFinite(lat) ? lat.toFixed(4) : 'N/A';
        row.insertCell().textContent = isFinite(lon) ? lon.toFixed(4) : 'N/A';
        
        allIndices.forEach(index => {
            const key = index.toLowerCase();
            if (selectedIndices.includes(index)) {
                row.insertCell().textContent = res[key] === 'N/S' ? 'N/A' : res[key];
            }
        });

        if (selectedIndices.includes('HPI')) {
            const categoryCell = row.insertCell();
            categoryCell.textContent = res.category;
            categoryCell.className = res.class;
        }

        if (isFinite(lat) && isFinite(lon)) {
            totalLat += lat;
            totalLon += lon;
            validSampleCount++;
        }
    });

    generateDiagrams(results, selectedIndices);
    
    // Map Initialization (Logic remains the same)
    if (validSampleCount === 0) { document.getElementById('mapid').innerHTML = '<p style="text-align:center; color:red; font-weight:bold;">Map Error: No valid Latitude/Longitude data found for geo-visualization.</p>'; return; }
    
    const centerLat = totalLat / validSampleCount; 
    const centerLon = totalLon / validSampleCount;
    if (map) map.remove(); 
    map = L.map('mapid').setView([centerLat, centerLon], 6);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' }).addTo(map);
    map.invalidateSize(); 

    // Add markers (Logic remains the same)
    results.forEach(res => {
        const lat = parseFloat(res.lat);
        const lon = parseFloat(res.lon);
        if (isFinite(lat) && isFinite(lon)) {
            let color; if (res.class.includes('High')) color = 'red'; else if (res.class.includes('Medium')) color = 'orange'; else color = 'green';
            let popupContent = `<b>Sample ID: ${res.id}</b><br>`;
            if (res.hpi !== 'N/S') popupContent += `HPI: ${res.hpi}<br>`;
            if (res.mef !== 'N/S') popupContent += `MEF: ${res.mef}<br>`;
            if (res.npi !== 'N/S') popupContent += `NPI: ${res.npi}<br>`;
            L.circleMarker([lat, lon], { radius: 8, fillColor: color, color: '#000', weight: 1, opacity: 1, fillOpacity: 0.8 }).addTo(map).bindPopup(popupContent);
        }
    });
}

function displayCFTable(results) {
    const cfTableBody = document.querySelector('#cf-table tbody');
    cfTableBody.innerHTML = ''; 

    const metals = ['As', 'Cd', 'Pb', 'Cr', 'Hg'];

    results.forEach(res => {
        const row = cfTableBody.insertRow();
        row.insertCell().textContent = res.id;

        metals.forEach(metal => {
            const cfValue = parseFloat(res.cf[metal]);
            const cell = row.insertCell();
            cell.textContent = isNaN(cfValue) ? 'N/A' : cfValue.toFixed(2);
            
            if (cfValue > 6) { cell.className = 'cf-high'; } else if (cfValue > 3) { cell.className = 'cf-significant'; } else if (cfValue > 1) { cell.className = 'cf-moderate'; } else if (cfValue >= 0) { cell.className = 'cf-low'; }
        });
    });
}

function setupComparisonModal(results, selectedIndices) {
    const modal = document.getElementById("comparisonModal");
    const btn = document.getElementById("openComparisonModal");
    const closeBtn = document.getElementById("closeComparisonModal");

    generateMultiIndexScatterChart(results, selectedIndices);

    btn.onclick = function() { modal.style.display = "block"; Chart.getChart('multiIndexScatterChart')?.resize(); }
    closeBtn.onclick = function() { modal.style.display = "none"; }
    window.onclick = function(event) { if (event.target == modal) { modal.style.display = "none"; } }
}


function generateDiagrams(results, selectedIndices) {
    const AQUA_TEAL = 'rgba(0, 188, 212, 0.85)';
    const DARK_PRIMARY = 'rgba(0, 77, 102, 0.85)'; 
    const SOFT_RED = 'rgba(239, 83, 80, 0.85)'; 
    const SOFT_YELLOW = 'rgba(255, 193, 7, 0.85)'; 
    const SOFT_GREEN = 'rgba(102, 187, 106, 0.85)'; 

    const allHpiValues = results.map(r => parseFloat(r.hpi)).filter(hpi => !isNaN(hpi));


    // --- 1. RADAR CHART (Overall Profile - Uses 'riskDistributionChart' canvas) ---
    if (selectedIndices.length > 0) {
        const metals = ['As', 'Cd', 'Pb', 'Cr', 'Hg'];
        
        const avgCF = metals.map(metal => {
            const sumCF = results.reduce((sum, res) => {
                const cfValue = parseFloat(res.cf[metal]);
                return sum + (isNaN(cfValue) ? 0 : cfValue);
            }, 0);
            return sumCF / results.length;
        });

        new Chart(document.getElementById('riskDistributionChart'), { 
            type: 'radar', 
            data: {
                labels: metals,
                datasets: [{
                    label: `Average Contamination Factor (CF)`,
                    data: avgCF,
                    backgroundColor: 'rgba(0, 188, 212, 0.2)', 
                    borderColor: AQUA_TEAL.replace('0.85', '1'), 
                    pointBackgroundColor: DARK_PRIMARY, 
                    pointBorderColor: '#fff',
                    borderWidth: 2
                }]
            },
            options: { 
                responsive: true, 
                maintainAspectRatio: false, 
                layout: { padding: { top: 10 } },
                plugins: { 
                    legend: { display: false },
                    title: { 
                        display: true, 
                        text: 'Overall Contamination Profile (Average CF)', 
                        position: 'top', 
                        font: { size: 16, weight: 'bold' },
                        color: DARK_PRIMARY,
                    }
                },
                scales: {
                    r: {
                        angleLines: { color: 'rgba(0, 77, 102, 0.2)' },
                        grid: { color: 'rgba(0, 77, 102, 0.2)' },
                        pointLabels: { font: { size: 12, weight: 'bold' }, color: 'var(--text-color)' },
                        suggestedMin: 0,
                        suggestedMax: 5, 
                        ticks: { backdropColor: 'rgba(255, 255, 255, 0.8)', color: 'var(--text-color)' }
                    }
                }
            }
        });
    } else {
         document.getElementById('riskDistributionChart').parentNode.innerHTML = 
             '<p class="chart-title" style="color: red; margin-top: 50px;">No indices selected. Data visualization unavailable.</p>';
    }

    // --- 2. HPI Statistical Summary (Bar Chart - Renders in 'hpiMetricsChart') ---
    if (selectedIndices.includes('HPI') && allHpiValues.length > 0) {
        
        const getMedian = arr => {
            const mid = Math.floor(arr.length / 2);
            const nums = [...arr].sort((a, b) => a - b);
            return arr.length % 2 !== 0 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2;
        };

        const minHPI = Math.min(...allHpiValues);
        const maxHPI = Math.max(...allHpiValues);
        const avgHPI = allHpiValues.reduce((a, b) => a + b, 0) / allHpiValues.length;
        const medianHPI = getMedian(allHpiValues);

        new Chart(document.getElementById('hpiMetricsChart'), {
            type: 'bar',
            data: {
                labels: ['Min HPI', 'Median HPI', 'Average HPI', 'Max HPI'],
                datasets: [{
                    label: 'HPI Score',
                    data: [minHPI, medianHPI, avgHPI, maxHPI],
                    backgroundColor: [SOFT_GREEN, SOFT_YELLOW, AQUA_TEAL, SOFT_RED], 
                    borderColor: DARK_PRIMARY,
                    borderWidth: 1,
                    borderRadius: 5
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    title: { display: false } // Use external title
                },
                scales: {
                    y: { beginAtZero: true, title: { display: true, text: 'HPI Score' } }
                }
            }
        });

    } else {
        document.getElementById('hpiMetricsChart').parentNode.innerHTML = 
            '<p class="chart-title" style="color: red; margin-top: 50px;">HPI not selected or insufficient data for statistical summary.</p>';
    }
    
    // --- 3. METAL CONTRIBUTION (NPI Contribution - Horizontal Bar FIX) ---
    if (selectedIndices.length > 0) {
        const metals = ['As', 'Cd', 'Pb', 'Cr', 'Hg'];
        
        const averageCFByMetal = metals.map(metal => {
            let sumCF = 0;
            let count = 0;
            
            results.forEach(res => {
                const cfValue = parseFloat(res.cf[metal]);
                if (!isNaN(cfValue)) {
                    sumCF += cfValue;
                    count++;
                }
            });
            return count > 0 ? sumCF / count : 0;
        });

        new Chart(document.getElementById('metalContributionChart'), {
            type: 'bar',
            data: { 
                labels: metals, 
                datasets: [{ 
                    label: `Average Contamination Factor (CF)`, 
                    data: averageCFByMetal, 
                    backgroundColor: AQUA_TEAL, borderColor: DARK_PRIMARY, borderWidth: 1, borderRadius: 5, 
                }] 
            },
            options: { 
                responsive: true, maintainAspectRatio: false, indexAxis: 'y', 
                layout: { padding: { top: 30 } }, 
                plugins: { 
                    legend: { display: false }, 
                    title: { 
                        display: true, 
                        text: 'Metal Contribution by Average Contamination Factor (CF)', 
                        position: 'top', font: { size: 16, weight: 'bold' }, color: DARK_PRIMARY 
                    } 
                },
                scales: { 
                    x: { beginAtZero: true, title: { display: true, text: 'Average CF Score', color: DARK_PRIMARY, font: { size: 10 } }, grid: { color: 'rgba(0, 0, 0, 0.05)' } }, 
                    y: { grid: { color: 'rgba(0, 0, 0, 0.05)' } }
                }
            }
        });
    } else {
        document.getElementById('metalContributionChart').parentNode.innerHTML = 
            '<p class="chart-title" style="margin-top: 50px;">No contamination indices selected.</p>';
    }
    
    // --- 4. STACKED BAR CHART (Sample Breakdown) ---
    if (selectedIndices.length > 0) {
        const metals = ['As', 'Cd', 'Pb', 'Cr', 'Hg'];
        const sampleIDs = results.map(r => r.id);
        
        const metalColors = { 'As': '#e74c3c', 'Cd': '#f1c40f', 'Pb': '#3498db', 'Cr': '#2ecc71', 'Hg': '#9b59b6' };
        
        const datasets = metals.map(metal => ({
            label: metal,
            data: results.map(r => parseFloat(r.cf[metal]) || 0),
            backgroundColor: metalColors[metal] || '#bdc3c7'
        }));

        new Chart(document.getElementById('cfStackedBarChart'), {
            type: 'bar',
            data: { labels: sampleIDs, datasets: datasets },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                indexAxis: 'y', 
                layout: { padding: { top: 10 } },
                plugins: { title: { display: true, text: 'Individual Sample Contamination Factors (CF)', position: 'top', font: { size: 16, weight: 'bold' }, color: DARK_PRIMARY }, tooltip: { mode: 'index', intersect: false } },
                scales: { x: { stacked: true, title: { display: true, text: 'Total Contamination Factor (CF)' }, beginAtZero: true }, y: { stacked: true, title: { display: false } } }
            }
        });
    } else {
        document.getElementById('cfStackedBarChart').parentNode.innerHTML = '<p class="chart-title" style="margin-top: 50px;">No indices selected for sample breakdown.</p>';
    }
}

function generateMultiIndexScatterChart(results, selectedIndices) {
    const SOFT_RED = 'rgba(239, 83, 80, 0.85)'; 
    const SOFT_YELLOW = 'rgba(255, 193, 7, 0.85)'; 
    const DARK_PRIMARY = 'rgba(0, 77, 102, 0.85)'; 

    const scatterData = results.map(res => ({
        x: parseFloat(res.hpi), y: parseFloat(res.npi), id: res.id, category: res.category
    })).filter(point => !isNaN(point.x) && !isNaN(point.y));

    const datasets = [];
    const categories = ['Low Pollution Risk', 'Medium Pollution Risk', 'High Pollution Risk', 'N/A'];
    const colors = { 'Low Pollution Risk': 'rgba(102, 187, 106, 0.85)', 'Medium Pollution Risk': SOFT_YELLOW, 'High Pollution Risk': SOFT_RED, 'N/A': 'rgba(108, 117, 125, 0.7)' };

    categories.forEach(cat => {
        const filteredData = scatterData.filter(d => d.category === cat);
        if (filteredData.length > 0) {
            datasets.push({ label: cat, data: filteredData, backgroundColor: colors[cat], borderColor: colors[cat].replace('0.85', '1'), pointRadius: 6, pointHoverRadius: 8 });
        }
    });

    const existingChart = Chart.getChart('multiIndexScatterChart');
    if (existingChart) existingChart.destroy();

    new Chart(document.getElementById('multiIndexScatterChart'), {
        type: 'scatter',
        data: { datasets: datasets },
        options: {
            responsive: true, maintainAspectRatio: false,
            plugins: {
                legend: { position: 'bottom' },
                title: { display: false } 
            },
            scales: {
                x: { beginAtZero: true, title: { display: true, text: 'HPI Value', color: DARK_PRIMARY }, grid: { color: 'rgba(0, 0, 0, 0.05)' } },
                y: { beginAtZero: true, title: { display: true, text: 'NPI Value', color: DARK_PRIMARY }, grid: { color: 'rgba(0, 0, 0, 0.05)' } }
            }
        }
    });
}

function downloadResults(results, selectedIndices) {
    const metals = ['As', 'Cd', 'Pb', 'Cr', 'Hg'];
    
    let csvHeader = "Sample ID,Latitude,Longitude,";
    const allIndices = ['HPI', 'MEF', 'NPI'];
    allIndices.forEach(index => {
        if (selectedIndices.includes(index)) {
            csvHeader += `${index} Value,`;
        }
    });
    if (selectedIndices.includes('HPI')) {
        csvHeader += `HPI Category,`;
    }
    metals.forEach(metal => {
        csvHeader += `${metal} (CF),`;
    });
    csvHeader = csvHeader.slice(0, -1) + "\n"; 

    let csvContent = csvHeader;

    results.forEach(res => {
        let rowContent = `${res.id},${res.lat},${res.lon},`;
        
        allIndices.forEach(index => {
            const key = index.toLowerCase();
            if (selectedIndices.includes(index)) {
                rowContent += `${res[key] === 'N/S' ? 'N/A' : res[key]},`;
            }
        });
        
        if (selectedIndices.includes('HPI')) {
            rowContent += `"${res.category}",`;
        }

        metals.forEach(metal => {
            rowContent += `${res.cf[metal] === 'N/S' ? 'N/A' : res.cf[metal]},`;
        });
        
        rowContent = rowContent.slice(0, -1) + "\n";
        csvContent += rowContent;
    });
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.setAttribute('download', 'JalSuraksha_Full_Results.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}