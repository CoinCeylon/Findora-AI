// Test script for verifying the Findora AI Ayurveda voice pipeline
async function testPipeline() {
  console.log('--- Testing Pipeline ---');

  // Test 1: Acute emergency
  console.log('\n[1] Testing Acute Emergency Detection...');
  const resEmergency = await fetch('http://localhost:3000/api/health/consult', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      translatedText: 'crushing chest pain and difficulty breathing',
      originalTranscript: 'crushing chest pain',
      language: 'en',
      userConfirmed: true
    })
  });
  const dataEmergency = await resEmergency.json();
  console.log('Emergency result:', {
    success: dataEmergency.success,
    isAcuteEmergency: dataEmergency.isAcuteEmergency,
    hasEmergencyNotice: !!dataEmergency.emergencyNotice
  });

  // Test 2: Unmatched query (no verified DB records)
  console.log('\n[2] Testing Non-medical / Unmatched Query...');
  const resUnmatched = await fetch('http://localhost:3000/api/health/consult', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      translatedText: 'quantum computer astrophysics galaxy rotation',
      language: 'en',
      userConfirmed: true
    })
  });
  const dataUnmatched = await resUnmatched.json();
  console.log('Unmatched result:', {
    success: dataUnmatched.success,
    recordsCount: dataUnmatched.database?.recordsCount,
    groundedInRecords: dataUnmatched.synthesis?.groundedInRecords,
    adviceExcerpt: dataUnmatched.synthesis?.traditionalUseSummary?.slice(0, 100)
  });

  // Test 3: Gastritis query (matched records)
  console.log('\n[3] Testing Gastritis Query (Grounded in Verified Records)...');
  const resGastritis = await fetch('http://localhost:3000/api/health/consult', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      translatedText: 'I have severe gastritis and stomach burning acid reflux',
      originalTranscript: 'මට බඩේ දැවිල්ල සහ ගැස්ට්‍රයිටිස් තියෙනවා',
      language: 'en',
      userConfirmed: true
    })
  });
  const dataGastritis = await resGastritis.json();
  console.log('Gastritis result:', {
    success: dataGastritis.success,
    statedConcern: dataGastritis.statedConcern,
    searchKeywords: dataGastritis.searchKeywords,
    mentionedDiseases: dataGastritis.mentionedDiseases,
    extractedSymptoms: dataGastritis.extractedSymptoms,
    recordsCount: dataGastritis.database?.recordsCount,
    diseaseRecords: dataGastritis.database?.diseaseRecords?.map(d => d.disease_name),
    medicineRecords: dataGastritis.database?.medicineRecords?.map(m => m.title),
    groundedInRecords: dataGastritis.synthesis?.groundedInRecords,
    treatmentDetailsOmittedNotice: !!dataGastritis.synthesis?.treatmentDetailsOmittedNotice,
    audioAvailable: dataGastritis.audio?.available
  });

  console.log('\n--- All verification tests completed ---');
}

testPipeline().catch(console.error);
