// app.js

document.getElementById('calculate-btn').addEventListener('click', handleCalculation);

// --- Reference Data ---
const DEFAULT_MPL = {
    'As': 10, 'Cd': 3, 'Pb': 10, 'Cr': 50, 'Hg': 1
};

const DEFAULT_BACKGROUND = {
    'As': 2.0, 'Cd': 0.5, 'Pb': 3.0, 'Cr': 15.0, 'Hg': 0.1
};

// --- CORE SAVE FUNCTION (CRITICAL FOR DASHBOARD SYNC) ---
// This ensures the record is saved to localStorage for dashboard retrieval.
function saveNewRecord(results, selectedIndices) {
    const newRecord = {
        id: Date.now().toString(),
        timestamp: new Date().toLocaleString(),
        results: results,
        selectedIndices: selectedIndices
    };

    const storedRecords = JSON.parse(localStorage.getItem('userAnalysisRecords') || '[]');
    storedRecords.push(newRecord);
    localStorage.setItem('userAnalysisRecords', JSON.stringify(storedRecords));
    
    return newRecord;
}
// --- END CORE SAVE FUNCTION ---


// --- Index Calculation Functions ---

function calculateHPI(data_row, mpl) {
    const metals = ['As', 'Cd', 'Pb', 'Cr', 'Hg'];
    const unitWeights = {};
    let sumWi = 0;
    metals.forEach(metal => { const Si = mpl[metal] || DEFAULT_MPL[metal]; if (Si > 0) { unitWeights[metal] = 1 / Si; sumWi += unitWeights[metal]; } });
    if (sumWi === 0) return NaN;
    let sumWiQi = 0;
    metals.forEach(metal => { const Ci = data_row.get(metal, 0) || 0; const Si = mpl[metal] || DEFAULT_MPL[metal]; const Wi = unitWeights[metal] || 0; if (Wi > 0 && Si > 0) { const Qi = 100 * (Ci / Si); sumWiQi += (Wi * Qi); } });
    return (sumWiQi / sumWi).toFixed(2);
}

function calculateMEF(data_row) {
    const metals = ['As', 'Cd', 'Pb', 'Cr', 'Hg'];
    let sumMEF = 0;
    let count = 0;
    metals.forEach(metal => { const Ci = data_row.get(metal, 0); const Cbi = DEFAULT_BACKGROUND[metal] || 1; if (Cbi > 0) { const MEF_value = Ci / Cbi; sumMEF += MEF_value; count++; } });
    return count > 0 ? (sumMEF / count).toFixed(2) : NaN;
}

function calculateNPI(data_row) {
    const metals = ['As', 'Cd', 'Pb', 'Cr', 'Hg'];
    let P_max = 0;
    let P_sum = 0;
    let count = 0;
    metals.forEach(metal => { const Ci = data_row.get(metal, 0); const Cbi = DEFAULT_BACKGROUND[metal] || 1; if (Cbi > 0) { const P_i = Ci / Cbi; P_sum += P_i; P_max = Math.max(P_max, P_i); count++; } });
    if (count === 0) return NaN;
    const P_avg = P_sum / count;
    const NPI_value = Math.sqrt((Math.pow(P_avg, 2) + Math.pow(P_max, 2)) / 2);
    return NPI_value.toFixed(2);
}

function calculateCF(data_row) {
    const metals = ['As', 'Cd', 'Pb', 'Cr', 'Hg'];
    const cf_values = {};
    metals.forEach(metal => { const Ci = data_row.get(metal, 0); const Cbi = DEFAULT_BACKGROUND[metal] || 1; if (Cbi > 0) { cf_values[metal] = (Ci / Cbi).toFixed(2); } else { cf_values[metal] = 'N/A'; } });
    return cf_values;
}
// --- End Calculation Functions ---

// --- Utility Functions ---
function categorizeHPI(hpiValue) {
    const hpi = parseFloat(hpiValue);
    if (isNaN(hpi)) return { category: 'N/A', class: 'category-NA' };
    if (hpi <= 100) return { category: 'Low Pollution Risk', class: 'category-Low' };
    if (hpi <= 200) return { category: 'Medium Pollution Risk', class: 'category-Medium' };
    return { category: 'High Pollution Risk', class: 'category-High' };
}

function getSelectedIndices() {
    const selected = {};
    const checkboxes = document.querySelectorAll('input[name="index"]:checked');
    checkboxes.forEach(checkbox => { selected[checkbox.value] = true; });
    return selected;
}

function getFriendlyErrorMessage(error) {
    const message = (error && error.message && typeof error.message === 'string') ? error.message : '';
    if (message === '') { return "❌ **Unexpected System Error:** A critical problem occurred during file reading. Please ensure your CSV is correctly structured, non-empty, and saved with standard encoding (UTF-8)."; }
    if (message.includes('Invalid LatLng object')) {
        let detail = "One or more of your Latitude or Longitude values are missing or contain non-numeric data.";
        const match = message.match(/found in sample (.*)\./);
        if (match && match[1]) { detail = `The coordinates for Sample ID **${match[1]}** are incorrect.`; }
        return `🛑 **Coordinate Error:** ${detail} Please check that your 'Latitude' and 'Longitude' columns contain only numbers and use the decimal point (.).`;
    } 
    if (message.includes('processing file')) { return "🛠️ **Data Formatting Error:** The application could not read your file headers or rows correctly. Please verify your column headers are spelled exactly as required ('Sample_ID', 'Latitude', 'As', etc.) and that all concentration values are numbers."; }
    return `❌ **Unexpected Error:** We encountered an unknown problem. Please check your file again. Details: ${message}`;
}

function parseCSV(csvText) {
    const lines = csvText.trim().split('\n').filter(line => line.trim() !== '');
    if (lines.length <= 1) { throw new Error('processing file: File is empty or contains only a header row.'); }
    const headers = lines[0].split(',').map(h => h.trim());
    const data = [];
    for (let i = 1; i < lines.length; i++) {
        const values = lines[i].split(',').map(v => v.trim());
        if (values.length !== headers.length) { console.warn(`Skipping row ${i + 1} due to inconsistent number of columns.`); continue; }
        const sample = {
            get: (key, defaultValue) => {
                const index = headers.indexOf(key);
                if (index !== -1) { const value = values[index]; return value === '' ? NaN : parseFloat(value); }
                return defaultValue;
            }
        };
        sample.Sample_ID = values[headers.indexOf('Sample_ID')] || `Row-${i+1}`;
        sample.Latitude = sample.get('Latitude', NaN);
        sample.Longitude = sample.get('Longitude', NaN);
        data.push(sample);
    }
    if (data.length === 0) { throw new Error('processing file: No valid data rows found after parsing.'); }
    return data;
}

function getMPL() {
    return {
        'As': parseFloat(document.getElementById('mpl-as').value) || DEFAULT_MPL.As,
        'Cd': parseFloat(document.getElementById('mpl-cd').value) || DEFAULT_MPL.Cd,
        'Pb': parseFloat(document.getElementById('mpl-pb').value) || DEFAULT_MPL.Pb,
        'Cr': parseFloat(document.getElementById('mpl-cr').value) || DEFAULT_MPL.Cr,
        'Hg': parseFloat(document.getElementById('mpl-hg').value) || DEFAULT_MPL.Hg,
    };
}


// --- Main Calculation Handler ---
function handleCalculation() {
    const fileInput = document.getElementById('data-upload');
    
    sessionStorage.removeItem('aquaAssessResults');

    if (fileInput.files.length === 0) {
        alert(getFriendlyErrorMessage({ message: 'fileInput.files.length' }));
        return;
    }

    const selectedIndices = getSelectedIndices(); 
    
    if (Object.keys(selectedIndices).length === 0) {
        alert("⚠️ Please select at least one pollution index (HPI, MEF, or NPI) to calculate.");
        return;
    }
    
    const file = fileInput.files[0];
    const reader = new FileReader();

    reader.onload = function(e) {
        const csv = e.target.result;
        try {
            const data = parseCSV(csv);
            const mpl = getMPL();
            const results = [];
            
            data.forEach(sample => {
                const lat = sample.Latitude;
                const lon = sample.Longitude;
                
                if (isNaN(lat) || isNaN(lon)) {
                    const sampleId = sample.Sample_ID || 'Unknown';
                    throw new Error(`Invalid LatLng object: (${lat}, ${lon}) found in sample ${sampleId}.`);
                }
                
                const result = {
                    id: sample.Sample_ID,
                    lat: lat,
                    lon: lon,
                    hpi: 'N/S', mef: 'N/S', npi: 'N/S',
                    cf: calculateCF(sample),
                    category: 'N/A', class: 'category-NA'
                };

                // Dynamic Calculation
                if (selectedIndices.HPI) {
                    result.hpi = calculateHPI(sample, mpl);
                    const categorization = categorizeHPI(result.hpi);
                    result.category = categorization.category;
                    result.class = categorization.class;
                }

                if (selectedIndices.MEF) {
                    result.mef = calculateMEF(sample);
                }

                if (selectedIndices.NPI) {
                    result.npi = calculateNPI(sample);
                }
                
                results.push(result);
            });
            
            // 1. SAVE RECORD PERMANENTLY (CRITICAL FIX for Dashboard Sync)
            saveNewRecord(results, Object.keys(selectedIndices));
            
            // 2. Save current session data for results page
            const resultsJSON = JSON.stringify(results);
            sessionStorage.setItem('selectedIndices', JSON.stringify(Object.keys(selectedIndices))); 
            sessionStorage.setItem('aquaAssessResults', resultsJSON);
            
            // 3. Redirect to results page
            window.location.href = 'results.html'; 

        } catch (error) {
            alert(getFriendlyErrorMessage(error)); 
            console.error('Technical Error during processing:', error);
        }
    };

    reader.readAsText(file);
}