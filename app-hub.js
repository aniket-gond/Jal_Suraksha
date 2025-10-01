// app-hub.js
// Handles authentication checks, user data loading, and routing for the Dashboard.

// --- Sample Data (Used for download button in index.html) ---
const SAMPLE_CSV_DATA = `Sample_ID,Latitude,Longitude,As,Cd,Pb,Cr,Hg
S-001,19.07,72.87,5.5,1.2,8.0,25.0,0.5
S-002,19.12,72.91,15.2,4.5,12.0,35.0,2.0
S-003,19.05,72.85,8.0,0.8,5.0,65.0,0.1
S-004,19.15,72.95,4.1,0.5,15.0,10.0,0.3
S-005,19.08,72.88,11.5,2.0,9.0,75.0,1.5
S-028,26.85,80.95,11.0,2.5,12.0,45.0,0.9
S-029,25.32,82.99,15.5,4.2,18.0,60.0,1.8
S-030,34.08,74.79,3.0,0.4,5.0,15.0,0.2
S-031,32.73,74.87,7.0,1.5,9.5,30.0,0.7
`;


// --- CORE FUNCTIONS ---

// Function to generate the narrative summary for the dashboard
function generateSummaryText(avgHPI, highRiskCount, totalSamples) {
    if (totalSamples === 0) {
        return "No data processed yet. Run a new analysis to generate your first summary!";
    }

    let statusText = '';
    
    if (avgHPI === 'N/A' || isNaN(parseFloat(avgHPI))) {
        statusText = 'HPI data is incomplete, but ';
    } else if (parseFloat(avgHPI) > 150) {
        statusText = `Overall contamination is **high** (Average HPI: ${avgHPI}). `;
    } else if (parseFloat(avgHPI) > 100) {
        statusText = `Contamination is **moderate** (Average HPI: ${avgHPI}). `;
    } else {
        statusText = `Overall water quality is **good** (Average HPI: ${avgHPI}). `;
    }

    if (highRiskCount > 0) {
        statusText += `A total of **${highRiskCount} samples** across your records were flagged as **High Pollution Risk**. Immediate detailed review is recommended.`;
    } else {
        statusText += `No samples across all your records were flagged as High Pollution Risk.`;
    }

    return statusText;
}


// Function to calculate and display KPIs on the dashboard
function updateDashboardKPIs(records) {
    const summaryBox = document.querySelector('.summary-box');
    
    let totalSamples = 0;
    let sumHPI = 0;
    let highRiskCount = 0;
    let hpiCount = 0;

    // ... (Data Calculation loop remains the same, calculating totalSamples, sumHPI, etc.) ...
    records.forEach(record => {
        if (record.results && record.results.length > 0) {
            totalSamples += record.results.length;
            
            record.results.forEach(sample => {
                const hpi = parseFloat(sample.hpi);
                
                if (!isNaN(hpi)) {
                    sumHPI += hpi;
                    hpiCount++;
                }
                
                if (record.selectedIndices.includes('HPI') && sample.class.includes('High')) {
                    highRiskCount++;
                }
            });
        }
    });

    const avgHPI = hpiCount > 0 ? (sumHPI / hpiCount).toFixed(1) : 'N/A';

    // --- DOM UPDATE POINTS ---
    // 1. Update the TOP KPI Cards
    document.getElementById('total-records').textContent = records.length;
    document.getElementById('avg-hpi').textContent = avgHPI;
    document.getElementById('high-risk-samples').textContent = highRiskCount;
    document.getElementById('total-samples-calculated').textContent = totalSamples;
    
    // 2. Update the Narrative Analytical Summary (CRITICAL DISPLAY FIX)
    const summaryText = generateSummaryText(avgHPI, highRiskCount, totalSamples);
    summaryBox.innerHTML = `<p>${summaryText}</p>`;
}


// Function to load and display previous records
function loadPreviousRecords() {
    const recordsList = document.getElementById('previous-records-list');
    if (!recordsList) return; 

    const storedRecords = JSON.parse(localStorage.getItem('userAnalysisRecords') || '[]');
    
    // Update KPIs based on current records (CRITICAL SYNCHRONIZATION POINT)
    updateDashboardKPIs(storedRecords);

    recordsList.innerHTML = '';
    
    if (storedRecords.length === 0) {
        recordsList.innerHTML = '<li style="color: #6c757d; padding: 15px;">No historical records found. Start a new analysis!</li>';
        return;
    }

    // Sort by newest first and display
    storedRecords.slice().reverse().forEach(record => { 
        const li = document.createElement('li');
        li.classList.add('record-item');
        li.dataset.recordId = record.id;
        
        const titleSpan = document.createElement('span');
        titleSpan.classList.add('record-title');
        titleSpan.textContent = `Record #${record.id.slice(-4)}`;

        const dateSpan = document.createElement('span');
        dateSpan.classList.add('record-date');
        dateSpan.textContent = record.timestamp;
        
        li.appendChild(titleSpan);
        li.appendChild(dateSpan);
        
        // Delete Button Setup
        const actionsDiv = document.createElement('div');
        actionsDiv.classList.add('record-actions');
        
        const deleteBtn = document.createElement('button');
        deleteBtn.classList.add('delete-btn');
        deleteBtn.innerHTML = '&#128465;'; // Trash icon
        deleteBtn.title = 'Delete Record';
        deleteBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (confirm(`Are you sure you want to delete analysis record #${record.id.slice(-4)}?`)) {
                deleteRecord(record.id);
            }
        });
        actionsDiv.appendChild(deleteBtn);
        li.appendChild(actionsDiv);
        
        // Add click handler to view the record
        li.addEventListener('click', () => viewPreviousRecord(record.id));
        recordsList.appendChild(li);
    });
}

// Function to handle viewing a previous record
function viewPreviousRecord(recordId) {
    const storedRecords = JSON.parse(localStorage.getItem('userAnalysisRecords') || '[]');
    const record = storedRecords.find(r => r.id === recordId);

    if (record && record.results && record.selectedIndices) {
        // Step 1: Save the specific record data to sessionStorage for the results page to read
        sessionStorage.setItem('aquaAssessResults', JSON.stringify(record.results));
        sessionStorage.setItem('selectedIndices', JSON.stringify(record.selectedIndices));
        
        // Step 2: Redirect the user to the results page
        window.location.href = 'results.html';
    } else {
        alert('Error: Selected record data is corrupt or not found.');
    }
}

// Deletion Functionality
function deleteRecord(recordIdToDelete) {
    let storedRecords = JSON.parse(localStorage.getItem('userAnalysisRecords') || '[]');
    
    // Filter out the record matching the ID
    storedRecords = storedRecords.filter(record => record.id !== recordIdToDelete);
    
    localStorage.setItem('userAnalysisRecords', JSON.stringify(storedRecords));
    
    // Reload the list and update KPIs
    loadPreviousRecords();
}

// Download Handler Function (for index.html)
function downloadSampleCSV() {
    const blob = new Blob([SAMPLE_CSV_DATA], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    
    link.href = URL.createObjectURL(blob);
    link.setAttribute('download', 'JalSuraksha_Sample_Data.csv');
    
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}


// --- DOMContentLoaded Listener for Input/Dashboard Pages ---
document.addEventListener('DOMContentLoaded', () => {
    // If on Dashboard, load records
    if (document.getElementById('previous-records-list')) {
        loadPreviousRecords();
    }
    
    // If on Input page, attach download listener
    const downloadBtn = document.getElementById('download-sample-btn');
    if (downloadBtn) {
        downloadBtn.addEventListener('click', downloadSampleCSV);
    }
});