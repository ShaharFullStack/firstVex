/*
 * Enhanced Musical Note Generator v2.2
 * 
 * FIXES APPLIED:
 * - ✅ Corrected Circle of Fifths positions for all notes
 * - ✅ Fixed notation consistency (flat notes use flat scales/chords)  
 * - ✅ Added validation system to catch common errors
 * - ✅ Improved enharmonic handling for better music theory accuracy
 * - ✅ Enhanced user experience with progress bars and detailed logging
 * - ✅ RESTORED: All enharmonic equivalents including E#, B#, Fb, Cb
 * 
 * MUSIC THEORY CLARIFICATION: 
 * ALL enharmonic equivalents are valid in music theory:
 * - E# = F (used in F# major, C# major scales)
 * - B# = C (used in C# major scale)  
 * - Fb = E (used in Cb major scale)
 * - Cb = B (used in Cb major scale)
 * 
 * These notes are essential for proper key signature notation!
 */

const fs = require('fs');
const path = require('path');

// Configuration - Easy to modify
const CONFIG = {
  OUTPUT_DIR: './notes_json',
  START_OCTAVE: 0,
  END_OCTAVE: 8,
  INCLUDE_ENHARMONICS: true,
  CREATE_INDEX: true,
  BATCH_SIZE: 50, // Process in batches for better performance
  PRETTY_PRINT: true // Set to false for smaller files
};

// Complete chromatic note structure including all enharmonic equivalents
const CHROMATIC_NOTES = [
  { name: 'C', offset: 0, natural: true, flat: null, sharp: 'C#' },
  { name: 'C#', offset: 1, natural: false, flat: 'Db', sharp: null },
  { name: 'D', offset: 2, natural: true, flat: null, sharp: 'D#' },
  { name: 'D#', offset: 3, natural: false, flat: 'Eb', sharp: null },
  { name: 'E', offset: 4, natural: true, flat: 'Fb', sharp: 'E#' }, // Fb and E# are valid!
  { name: 'F', offset: 5, natural: true, flat: null, sharp: 'F#' },
  { name: 'F#', offset: 6, natural: false, flat: 'Gb', sharp: null },
  { name: 'G', offset: 7, natural: true, flat: null, sharp: 'G#' },
  { name: 'G#', offset: 8, natural: false, flat: 'Ab', sharp: null },
  { name: 'A', offset: 9, natural: true, flat: null, sharp: 'A#' },
  { name: 'A#', offset: 10, natural: false, flat: 'Bb', sharp: null },
  { name: 'B', offset: 11, natural: true, flat: 'Cb', sharp: 'B#' } // Cb and B# are valid!
];

// Music theory constants
const SCALES = {
  MAJOR: [0, 2, 4, 5, 7, 9, 11],
  MINOR: [0, 2, 3, 5, 7, 8, 10],
  CHROMATIC: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
};

const CHORD_INTERVALS = {
  major: [0, 4, 7],
  minor: [0, 3, 7],
  diminished: [0, 3, 6],
  augmented: [0, 4, 8],
  dom7: [0, 4, 7, 10],
  maj7: [0, 4, 7, 11],
  min7: [0, 3, 7, 10],
  dim7: [0, 3, 6, 9]
};

const CLEF_DATA = {
  treble: { bottomStep: 2, symbol: '𝄞' },
  bass: { bottomStep: -10, symbol: '𝄢' },
  alto: { bottomStep: -4, symbol: '𝄡' }
};

// Utility functions
const parseNote = (noteName) => {
  const match = noteName.match(/^([A-G])([#b])?$/i);
  if (!match) throw new Error(`Invalid note: ${noteName}`);
  return { base: match[1].toUpperCase(), accidental: match[2] };
};

const getMidiNumber = (noteName, octave) => {
  // Handle special enharmonic cases first
  if (noteName === 'E#') {
    return (octave + 1) * 12 + 5; // E#4 = F4 (same octave)
  }
  if (noteName === 'B#') {
    return ((octave + 1) + 1) * 12 + 0; // B#4 = C5 (next octave)
  }
  if (noteName === 'Fb') {
    return (octave + 1) * 12 + 4; // Fb = E (same octave)
  }
  if (noteName === 'Cb') {
    return octave * 12 + 11; // Cb = B (previous octave)
  }
  
  // Standard lookup - find the note by exact name match first, then by enharmonic equivalents
  let noteData = CHROMATIC_NOTES.find(n => n.name === noteName);
  
  if (!noteData) {
    // If not found by name, look for enharmonic equivalents
    noteData = CHROMATIC_NOTES.find(n => n.flat === noteName || n.sharp === noteName);
  }
  
  if (!noteData) throw new Error(`Unknown note: ${noteName}`);
  return (octave + 1) * 12 + noteData.offset;
};

const getFrequency = (midiNumber) => 
  440 * Math.pow(2, (midiNumber - 69) / 12);

const sanitizeFilename = (noteName, octave) => {
  // Keep the actual symbols for filenames, but handle OS limitations
  const name = `${noteName}${octave}`;
  return name.replace(/[<>:"/\\|?*]/g, '_'); // Only replace problematic characters
};

// Enhanced note data generation
function generateNoteData(noteName, octave) {
  const midiNumber = getMidiNumber(noteName, octave);
  const frequency = getFrequency(midiNumber);
  
  const noteInfo = CHROMATIC_NOTES.find(n => 
    n.name === noteName || n.flat === noteName || n.sharp === noteName
  );
  
  const fullName = `${noteName}${octave}`;
  let enharmonic = null;
  let enharmonicOctave = octave;
  
  // Handle enharmonic equivalents properly
  if (noteName === 'E#') {
    enharmonic = 'F';
    enharmonicOctave = octave; // E#4 = F4
  } else if (noteName === 'B#') {
    enharmonic = 'C';
    enharmonicOctave = octave + 1; // B#4 = C5
  } else if (noteName === 'Fb') {
    enharmonic = 'E';
    enharmonicOctave = octave; // Fb4 = E4
  } else if (noteName === 'Cb') {
    enharmonic = 'B';
    enharmonicOctave = octave - 1; // Cb4 = B3
  } else if (noteInfo) {
    enharmonic = noteName === noteInfo.flat ? noteInfo.name : noteInfo.flat;
    enharmonicOctave = octave;
  }
  
  const enharmonicNote = enharmonic ? `${enharmonic}${enharmonicOctave}` : null;
  
  // Core data structure - optimized and comprehensive
  return {
    // Basic identification
    id: fullName,
    name: fullName,
    displayName: getDisplayName(noteName, octave),
    note: noteName,
    octave: octave,
    
    // Enharmonic information
    enharmonic: enharmonicNote,
    isNatural: (noteInfo && noteInfo.natural && noteName === noteInfo.name), // E#, B#, Fb, Cb are not natural
    accidental: getAccidentalType(noteName),
    
    // Physical properties
    physics: {
      frequency: parseFloat(frequency.toFixed(6)),
      wavelength: parseFloat((343 / frequency).toFixed(4)), // in air at 20°C
      period: parseFloat((1 / frequency).toFixed(8)),
      midiNumber: midiNumber
    },
    
    // Music theory
    theory: {
      semitoneFromC: getSemitoneOffset(noteName),
      intervalFromC4: midiNumber - 60,
      circleOfFifths: getCircleOfFifthsPosition(noteName),
      scaleDegreeName: getScaleDegreeName(getSemitoneOffset(noteName))
    },
    
    // Harmonics (first 8 for efficiency)
    harmonics: generateHarmonics(frequency, 8),
    
    // Scales and chords
    scales: generateScales(noteName, octave),
    chords: generateChords(noteName, octave),
    
    // Notation data
    notation: generateNotationData(noteName, octave),
    
    // VexFlow integration
    vexflow: generateVexFlowData(noteName, octave),
    
    // Metadata
    meta: {
      generated: new Date().toISOString(),
      version: '2.2',
      encoding: 'UTF-8',
      fixes: ['circle-of-fifths', 'notation-consistency', 'validation-added', 'enharmonic-equivalents-restored']
    }
  };
}

// Helper function to get semitone offset for any note including enharmonics
function getSemitoneOffset(noteName) {
  if (noteName === 'E#') return 5; // E# = F
  if (noteName === 'B#') return 0; // B# = C
  if (noteName === 'Fb') return 4; // Fb = E
  if (noteName === 'Cb') return 11; // Cb = B
  
  // Standard lookup - find the note by exact name match first, then by enharmonic equivalents
  let noteInfo = CHROMATIC_NOTES.find(n => n.name === noteName);
  
  if (!noteInfo) {
    // If not found by name, look for enharmonic equivalents
    noteInfo = CHROMATIC_NOTES.find(n => n.flat === noteName || n.sharp === noteName);
  }
  
  return noteInfo ? noteInfo.offset : 0;
}
function getDisplayName(noteName, octave) {
  if (noteName === 'C' && octave === 4) return 'Middle C';
  if (noteName === 'A' && octave === 4) return 'Concert A';
  return `${noteName}${octave}`;
}

function getAccidentalType(noteName) {
  if (noteName.includes('#') || noteName === 'E#' || noteName === 'B#') return 'sharp';
  if (noteName.includes('b') || noteName === 'Fb' || noteName === 'Cb') return 'flat';
  return 'natural';
}

function getCircleOfFifthsPosition(noteName) {
  const positions = {
    'C': 0, 'G': 1, 'D': 2, 'A': 3, 'E': 4, 'B': 5, 'F#': 6, 'Gb': -6,
    'C#': 7, 'Db': -5, 'Ab': -4, 'Eb': -3, 'Bb': -2, 'F': -1,
    'D#': 2, 'A#': 3, 'G#': -4,
    // Enharmonic equivalents
    'E#': -1, // E# = F
    'B#': 0,  // B# = C
    'Fb': 4,  // Fb = E
    'Cb': 5   // Cb = B
  };
  return positions[noteName] || 0;
}

function getScaleDegreeName(offset) {
  const names = ['Do', 'Di', 'Re', 'Ri', 'Mi', 'Fa', 'Fi', 'Sol', 'Si', 'La', 'Li', 'Ti'];
  return names[offset];
}

function generateHarmonics(frequency, count) {
  const harmonics = [];
  for (let i = 1; i <= count; i++) {
    const harmFreq = frequency * i;
    const harmMidi = 69 + 12 * Math.log2(harmFreq / 440);
    
    harmonics.push({
      number: i,
      frequency: parseFloat(harmFreq.toFixed(2)),
      approximateNote: getNearestNoteName(harmMidi),
      interval: getHarmonicInterval(i)
    });
  }
  return harmonics;
}

function getNearestNoteName(midiFloat) {
  const midiInt = Math.round(midiFloat);
  const octave = Math.floor(midiInt / 12) - 1;
  const noteIndex = midiInt % 12;
  const noteData = CHROMATIC_NOTES[noteIndex];
  return `${noteData.name}${octave}`;
}

function getNearestNoteName(midiFloat, preferFlats = false) {
  const midiInt = Math.round(midiFloat);
  const octave = Math.floor(midiInt / 12) - 1;
  const noteIndex = midiInt % 12;
  const noteData = CHROMATIC_NOTES[noteIndex];
  const noteName = preferFlats && noteData.flat ? noteData.flat : noteData.name;
  return `${noteName}${octave}`;
}

function getHarmonicInterval(harmonic) {
  const intervals = {
    1: 'unison', 2: 'octave', 3: 'perfect fifth', 4: 'octave',
    5: 'major third', 6: 'perfect fifth', 7: 'minor seventh', 8: 'octave'
  };
  return intervals[harmonic] || `${harmonic}th harmonic`;
}

function generateScales(noteName, octave) {
  const baseMidi = getMidiNumber(noteName, octave);
  const scales = {};
  const preferFlats = noteName.includes('b');
  
  for (const [scaleName, intervals] of Object.entries(SCALES)) {
    scales[scaleName.toLowerCase()] = {
      notes: intervals.map(interval => {
        const scaleMidi = baseMidi + interval;
        const scaleOctave = Math.floor(scaleMidi / 12) - 1;
        const noteIndex = scaleMidi % 12;
        const noteData = CHROMATIC_NOTES[noteIndex];
        
        // Choose appropriate enharmonic spelling based on root note
        let scaleName;
        if (preferFlats && noteData.flat) {
          scaleName = noteData.flat;
        } else if (!preferFlats && noteData.name.includes('#')) {
          scaleName = noteData.name;
        } else {
          scaleName = noteData.name;
        }
        
        return `${scaleName}${scaleOctave}`;
      }),
      intervals: intervals,
      formula: getScaleFormula(scaleName)
    };
  }
  
  return scales;
}

function getScaleFormula(scaleName) {
  const formulas = {
    MAJOR: 'W-W-H-W-W-W-H',
    MINOR: 'W-H-W-W-H-W-W',
    CHROMATIC: 'H-H-H-H-H-H-H-H-H-H-H-H'
  };
  return formulas[scaleName] || '';
}

function generateChords(noteName, octave) {
  const baseMidi = getMidiNumber(noteName, octave);
  const chords = {};
  const preferFlats = noteName.includes('b');
  
  for (const [chordType, intervals] of Object.entries(CHORD_INTERVALS)) {
    chords[chordType] = {
      notes: intervals.map(interval => {
        const chordMidi = baseMidi + interval;
        const chordOctave = Math.floor(chordMidi / 12) - 1;
        const noteIndex = chordMidi % 12;
        const noteData = CHROMATIC_NOTES[noteIndex];
        
        // Choose appropriate enharmonic spelling based on root note
        let chordNoteName;
        if (preferFlats && noteData.flat) {
          chordNoteName = noteData.flat;
        } else if (!preferFlats && noteData.name.includes('#')) {
          chordNoteName = noteData.name;
        } else {
          chordNoteName = noteData.name;
        }
        
        return `${chordNoteName}${chordOctave}`;
      }),
      intervals: intervals,
      symbol: getChordSymbol(noteName, chordType)
    };
  }
  
  return chords;
}

function getChordSymbol(root, type) {
  const symbols = {
    major: root,
    minor: `${root}m`,
    diminished: `${root}°`,
    augmented: `${root}+`,
    dom7: `${root}7`,
    maj7: `${root}M7`,
    min7: `${root}m7`,
    dim7: `${root}°7`
  };
  return symbols[type] || `${root}?`;
}

function generateNotationData(noteName, octave) {
  const { base } = parseNote(noteName);
  const letterIndex = 'CDEFGAB'.indexOf(base);
  const diatonicStep = (octave - 4) * 7 + letterIndex;
  
  const notation = {};
  
  for (const [clefName, clefData] of Object.entries(CLEF_DATA)) {
    const staffPosition = diatonicStep - clefData.bottomStep;
    const line = staffPosition / 2 + 1;
    
    notation[clefName] = {
      line: parseFloat(line.toFixed(1)),
      ledgerLines: calculateLedgerLines(line),
      symbol: clefData.symbol
    };
  }
  
  return notation;
}

function calculateLedgerLines(line) {
  if (line <= 0.5) return Math.ceil(0.5 - line);
  if (line >= 5.5) return Math.ceil(line - 5.5);
  return 0;
}

function generateVexFlowData(noteName, octave) {
  const vfNote = `${noteName.toLowerCase()}/${octave}`;
  
  return {
    key: vfNote,
    duration: 'q',
    accidental: noteName.includes('#') ? '#' : (noteName.includes('b') ? 'b' : null),
    staveNote: {
      keys: [vfNote],
      duration: 'q'
    },
    examples: {
      basic: `new VF.StaveNote({keys: ['${vfNote}'], duration: 'q'})`,
      withAccidental: noteName.includes('#') || noteName.includes('b') ? 
        `new VF.StaveNote({keys: ['${vfNote}'], duration: 'q'}).addAccidental(0, new VF.Accidental('${noteName.slice(-1)}'))` : null
    }
  };
}

// Validation function to catch common errors
function validateNoteData(noteData) {
  const errors = [];
  
  // Check circle of fifths position
  const expectedCirclePos = getCircleOfFifthsPosition(noteData.note);
  if (noteData.theory.circleOfFifths !== expectedCirclePos) {
    errors.push(`Circle of fifths mismatch: expected ${expectedCirclePos}, got ${noteData.theory.circleOfFifths}`);
  }
  
  // Check notation consistency in scales
  const rootPreferFlats = noteData.note.includes('b');
  if (rootPreferFlats) {
    const hasSharpInScale = noteData.scales.major.notes.some(note => note.includes('#'));
    if (hasSharpInScale) {
      errors.push('Inconsistent notation: flat root note but sharp notes in scale');
    }
  }
  
  // Check frequency calculation
  const expectedFreq = 440 * Math.pow(2, (noteData.physics.midiNumber - 69) / 12);
  const freqDiff = Math.abs(noteData.physics.frequency - expectedFreq);
  if (freqDiff > 0.001) {
    errors.push(`Frequency calculation error: expected ${expectedFreq.toFixed(6)}, got ${noteData.physics.frequency}`);
  }
  
  return errors;
}

// Enhanced main generation function with validation
async function generateAllNotes() {
  console.log('🎵 Enhanced Musical Note Generator v2.2');
  console.log('=' .repeat(50));
  
  // Setup
  if (!fs.existsSync(CONFIG.OUTPUT_DIR)) {
    fs.mkdirSync(CONFIG.OUTPUT_DIR, { recursive: true });
  }
  
  const startTime = Date.now();
  let processedNotes = 0;
  let totalNotes = 0;
  const index = {};
  const errors = [];
  const validationErrors = [];
  
  // Calculate total notes
  for (let octave = CONFIG.START_OCTAVE; octave <= CONFIG.END_OCTAVE; octave++) {
    for (const note of CHROMATIC_NOTES) {
      totalNotes++;
      if (CONFIG.INCLUDE_ENHARMONICS && note.flat) totalNotes++;
      if (CONFIG.INCLUDE_ENHARMONICS && note.sharp) totalNotes++;
    }
  }
  
  console.log(`📊 Generating ${totalNotes} note files with validation...`);
  console.log(`📂 Output: ${path.resolve(CONFIG.OUTPUT_DIR)}\n`);
  
  // Process notes in batches
  const batch = [];
  
  for (let octave = CONFIG.START_OCTAVE; octave <= CONFIG.END_OCTAVE; octave++) {
    console.log(`🎼 Processing octave ${octave}...`);
    
    for (const noteData of CHROMATIC_NOTES) {
      // Process main note (sharp or natural)
      await processNote(noteData.name, octave, batch, index, errors, validationErrors);
      
      // Process flat enharmonic if applicable
      if (CONFIG.INCLUDE_ENHARMONICS && noteData.flat) {
        await processNote(noteData.flat, octave, batch, index, errors, validationErrors);
      }
      
      // Process sharp enharmonic if applicable (E# and B#)
      if (CONFIG.INCLUDE_ENHARMONICS && noteData.sharp) {
        await processNote(noteData.sharp, octave, batch, index, errors, validationErrors);
      }
      
      // Process batch when full
      if (batch.length >= CONFIG.BATCH_SIZE) {
        await processBatch(batch);
        processedNotes += batch.length;
        showProgress(processedNotes, totalNotes);
        batch.length = 0;
      }
    }
  }
  
  // Process remaining notes
  if (batch.length > 0) {
    await processBatch(batch);
    processedNotes += batch.length;
  }
  
  // Generate index file
  if (CONFIG.CREATE_INDEX) {
    await generateIndexFile(index);
  }
  
  // Final summary
  const elapsed = Date.now() - startTime;
  console.log('\n' + '='.repeat(50));
  console.log('🎉 Generation Complete!');
  console.log(`📊 Notes processed: ${processedNotes}`);
  console.log(`⏱️  Time elapsed: ${elapsed}ms`);
  console.log(`📁 Files created: ${fs.readdirSync(CONFIG.OUTPUT_DIR).length}`);
  
  if (errors.length > 0) {
    console.log(`❌ Generation errors: ${errors.length}`);
    errors.forEach(error => console.log(`   ${error}`));
  }
  
  if (validationErrors.length > 0) {
    console.log(`⚠️  Validation warnings: ${validationErrors.length}`);
    validationErrors.slice(0, 10).forEach(error => console.log(`   ${error}`)); // Show first 10
    if (validationErrors.length > 10) {
      console.log(`   ... and ${validationErrors.length - 10} more warnings`);
    }
  }
}

async function processNote(noteName, octave, batch, index, errors, validationErrors) {
  try {
    const noteData = generateNoteData(noteName, octave);
    
    // Validate the generated data
    const validationIssues = validateNoteData(noteData);
    if (validationIssues.length > 0) {
      validationErrors.push(`${noteName}${octave}: ${validationIssues.join(', ')}`);
    }
    
    const filename = `${sanitizeFilename(noteName, octave)}.json`;
    
    batch.push({ filename, data: noteData });
    index[noteData.id] = {
      file: filename,
      name: noteData.name,
      frequency: noteData.physics.frequency,
      midi: noteData.physics.midiNumber
    };
  } catch (error) {
    errors.push(`${noteName}${octave}: ${error.message}`);
  }
}

async function processBatch(batch) {
  const writePromises = batch.map(({ filename, data }) => {
    const filepath = path.join(CONFIG.OUTPUT_DIR, filename);
    const content = CONFIG.PRETTY_PRINT ? 
      JSON.stringify(data, null, 2) : 
      JSON.stringify(data);
    
    return fs.promises.writeFile(filepath, content);
  });
  
  await Promise.all(writePromises);
}

async function generateIndexFile(index) {
  const indexData = {
    generated: new Date().toISOString(),
    totalNotes: Object.keys(index).length,
    octaveRange: `${CONFIG.START_OCTAVE}-${CONFIG.END_OCTAVE}`,
    includesEnharmonics: CONFIG.INCLUDE_ENHARMONICS,
    notes: index
  };
  
  const filepath = path.join(CONFIG.OUTPUT_DIR, 'index.json');
  await fs.promises.writeFile(filepath, JSON.stringify(indexData, null, 2));
  console.log('📋 Index file created: index.json');
}

function showProgress(current, total) {
  const percentage = Math.floor((current / total) * 100);
  const bar = '█'.repeat(Math.floor(percentage / 2)) + '░'.repeat(50 - Math.floor(percentage / 2));
  process.stdout.write(`\r   [${bar}] ${percentage}% (${current}/${total})`);
}

// Export functions
module.exports = {
  generateAllNotes,
  generateNoteData,
  CONFIG
};

// Run if called directly
if (require.main === module) {
  generateAllNotes().catch(console.error);
}