import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ContextualMediaStore } from '../server/contextualMediaStore.ts';

function makeValidWavBuffer(byteLen = 256): Buffer {
  const buf = Buffer.alloc(byteLen, 0x11);
  // RIFF....WAVEfmt 
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(byteLen - 8, 4);
  buf.write('WAVE', 8, 'ascii');
  buf.write('fmt ', 12, 'ascii');
  return buf;
}

function makeValidWebmBuffer(byteLen = 256): Buffer {
  const buf = Buffer.alloc(byteLen, 0x22);
  // EBML header: 1A 45 DF A3
  buf[0] = 0x1a;
  buf[1] = 0x45;
  buf[2] = 0xdf;
  buf[3] = 0xa3;
  return buf;
}

function makeValidPngBuffer(byteLen = 64): Buffer {
  const buf = Buffer.alloc(byteLen, 0x33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf, 0);
  return buf;
}

function makeValidJpegBuffer(byteLen = 64): Buffer {
  const buf = Buffer.alloc(byteLen, 0x44);
  buf[0] = 0xff;
  buf[1] = 0xd8;
  buf[2] = 0xff;
  buf[3] = 0xe0;
  return buf;
}

function makeValidMp4Buffer(byteLen = 96): Buffer {
  const buf = Buffer.alloc(byteLen, 0x55);
  buf.writeUInt32BE(24, 0);
  buf.write('ftyp', 4, 'ascii');
  buf.write('isom', 8, 'ascii');
  return buf;
}

function runTests() {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'shabdafun-ctx-media-'));

  try {
    const store = new ContextualMediaStore(tempRoot);
    const questionKey = 'abhyasa:sah-kah:q:q1:question';
    const opt0Key = 'abhyasa:sah-kah:q:q1:opt:0';
    const opt1Key = 'abhyasa:sah-kah:q:q1:opt:1';

    // 1. Save recorded audio for question "सः कः?" and confirm published audio override
    const wavBytes = makeValidWavBuffer(320);
    const audioSave = store.saveItemMedia({
      itemKey: questionKey,
      kind: 'audio',
      base64Data: `data:audio/wav;base64,${wavBytes.toString('base64')}`,
      sectionLabel: 'Abhyāsa',
      topicLabel: 'सः कः?',
      itemLabel: 'Question: सः कः?',
      sanskritText: 'सः कः?',
      durationSec: 1.85,
      source: 'recorded',
      actor: 'dev_owner',
    });
    assert.equal(audioSave.ok, true, 'Expected valid WAV audio save to succeed');
    if (!audioSave.ok) throw new Error('unreachable');
    assert.ok(audioSave.override.audio?.url.startsWith('/media/contextual/audio/'));
    assert.equal(audioSave.override.audio?.source, 'recorded');

    const audioOverrides = store.getPublishedAudioOverrides();
    assert.equal(audioOverrides.length, 1);
    assert.equal(audioOverrides[0].itemKey, questionKey);
    assert.equal(audioOverrides[0].sanskritText, 'सः कः?');
    assert.ok(audioOverrides[0].assetId.startsWith('ctx_'));

    // 2. Upload PNG image, then replace with JPEG image — confirm replaced PNG is safely archived in Recycle Bin
    const pngBytes = makeValidPngBuffer(128);
    const imgSave1 = store.saveItemMedia({
      itemKey: questionKey,
      kind: 'image',
      base64Data: `data:image/png;base64,${pngBytes.toString('base64')}`,
      sectionLabel: 'Abhyāsa',
      topicLabel: 'सः कः?',
      itemLabel: 'Question: सः कः?',
      sanskritText: 'सः कः?',
      actor: 'dev_owner',
    });
    assert.equal(imgSave1.ok, true);
    if (!imgSave1.ok) throw new Error('unreachable');
    const firstImgFilename = imgSave1.override.image!.filename;
    assert.equal(imgSave1.override.activeVisualMode, 'image');
    assert.equal(
      fs.existsSync(path.join(store.publicImagesDir, firstImgFilename)),
      true,
      'First image should exist in public images dir',
    );

    const jpgBytes = makeValidJpegBuffer(144);
    const imgSave2 = store.saveItemMedia({
      itemKey: questionKey,
      kind: 'image',
      base64Data: `data:image/jpeg;base64,${jpgBytes.toString('base64')}`,
      sectionLabel: 'Abhyāsa',
      topicLabel: 'सः कः?',
      itemLabel: 'Question: सः कः?',
      sanskritText: 'सः कः?',
      actor: 'dev_owner',
    });
    assert.equal(imgSave2.ok, true);
    if (!imgSave2.ok) throw new Error('unreachable');
    assert.ok(imgSave2.replacedEntry, 'Replacing an image must archive previous image in Recycle Bin');
    assert.equal(imgSave2.replacedEntry!.filename, firstImgFilename);
    assert.equal(
      fs.existsSync(path.join(store.publicImagesDir, firstImgFilename)),
      false,
      'Replaced image must be removed from public dir',
    );
    assert.equal(
      fs.existsSync(path.join(store.recycleDir, firstImgFilename)),
      true,
      'Replaced image must be safely preserved in private recycle dir',
    );

    // 3. Upload MP4 video and verify activeVisualMode switches to 'video'; verify toggling visual mode
    const mp4Bytes = makeValidMp4Buffer(200);
    const vidSave = store.saveItemMedia({
      itemKey: questionKey,
      kind: 'video',
      base64Data: `data:video/mp4;base64,${mp4Bytes.toString('base64')}`,
      sectionLabel: 'Abhyāsa',
      topicLabel: 'सः कः?',
      itemLabel: 'Question: सः कः?',
      sanskritText: 'सः कः?',
      actor: 'dev_owner',
    });
    assert.equal(vidSave.ok, true);
    if (!vidSave.ok) throw new Error('unreachable');
    assert.equal(vidSave.override.activeVisualMode, 'video');
    assert.equal(vidSave.override.video?.mimeType, 'video/mp4');

    const modeSwitch = store.setActiveVisualMode(questionKey, 'image');
    assert.equal(modeSwitch.ok, true);
    if (modeSwitch.ok) {
      assert.equal(modeSwitch.override.activeVisualMode, 'image');
    }

    // 4. Edit answer option 0 independently — verify option 1 and question remain strictly isolated
    const opt0AudioBytes = makeValidWebmBuffer(300);
    const opt0Save = store.saveItemMedia({
      itemKey: opt0Key,
      kind: 'audio',
      base64Data: `data:audio/webm;base64,${opt0AudioBytes.toString('base64')}`,
      sectionLabel: 'Abhyāsa',
      topicLabel: 'सः कः?',
      itemLabel: 'Option 1: सः बालकः।',
      sanskritText: 'सः बालकः।',
      source: 'uploaded',
      actor: 'dev_owner',
    });
    assert.equal(opt0Save.ok, true);
    assert.equal(store.getItemOverride(opt1Key), null, 'Unedited sibling option must remain untouched');
    assert.equal(
      store.getItemOverride(questionKey)?.audio?.url,
      audioSave.override.audio?.url,
      'Editing option 0 must not alter question audio',
    );
    assert.equal(store.getPublishedAudioOverrides().length, 2);

    // 5. Reject spoofed/invalid magic bytes without corrupting saved assets
    const spoofed = Buffer.from('<html><script>alert(1)</script></html>', 'utf8');
    const badImage = store.saveItemMedia({
      itemKey: questionKey,
      kind: 'image',
      base64Data: spoofed.toString('base64'),
      sectionLabel: 'Abhyāsa',
      topicLabel: 'सः कः?',
      itemLabel: 'Spoof test',
      actor: 'dev_owner',
    });
    assert.equal(badImage.ok, false);
    if (!badImage.ok) assert.equal(badImage.status, 400);

    const badAudio = store.saveItemMedia({
      itemKey: questionKey,
      kind: 'audio',
      base64Data: Buffer.alloc(200, 0x41).toString('base64'),
      sectionLabel: 'Abhyāsa',
      topicLabel: 'सः कः?',
      itemLabel: 'Spoof audio',
      actor: 'dev_owner',
    });
    assert.equal(badAudio.ok, false);
    if (!badAudio.ok) assert.equal(badAudio.status, 400);
    // Existing saved image & audio must remain intact
    assert.equal(store.getItemOverride(questionKey)?.image?.filename, imgSave2.override.image?.filename);
    assert.equal(store.getItemOverride(questionKey)?.audio?.filename, audioSave.override.audio?.filename);

    // 6. Soft-delete image, video, and audio on questionKey -> removed from learner manifest & moved to Recycle Bin with >= 30-day retention
    const delImg = store.softDeleteItemMedia({ itemKey: questionKey, kind: 'image', actor: 'dev_owner' });
    const delVid = store.softDeleteItemMedia({ itemKey: questionKey, kind: 'video', actor: 'dev_owner' });
    const delAud = store.softDeleteItemMedia({ itemKey: questionKey, kind: 'audio', actor: 'dev_owner' });
    assert.equal(delImg.ok, true);
    assert.equal(delVid.ok, true);
    assert.equal(delAud.ok, true);
    if (!delAud.ok || !delImg.ok || !delVid.ok) throw new Error('unreachable');

    assert.equal(store.getItemOverride(questionKey), null, 'Fully deleted item should be removed from public overrides');
    assert.equal(
      store.getPublishedAudioOverrides().some((a) => a.itemKey === questionKey),
      false,
      'Deleted audio must no longer be published',
    );

    const binItems = store.listRecycleBin();
    // 1 replaced PNG + 3 soft-deleted assets (JPG, MP4, WAV) = 4 items
    assert.equal(binItems.length, 4);
    for (const entry of binItems) {
      assert.equal(entry.sectionLabel, 'Abhyāsa');
      assert.equal(entry.topicLabel, 'सः कः?');
      assert.equal(entry.itemKey, questionKey);
      const retentionDays = (new Date(entry.retainUntil).getTime() - new Date(entry.deletedAt).getTime()) / (1000 * 60 * 60 * 24);
      assert.ok(retentionDays >= 29.9, `Expected >= 30 day retention, got ${retentionDays}`);
    }

    // 7. Verify authenticated Recycle Bin preview reader returns intact bytes
    const preview = store.readRecycleBinFile(delAud.binEntry.id);
    assert.ok(preview, 'Recycle Bin file should be readable for preview');
    assert.equal(Buffer.compare(preview!.buf, wavBytes), 0, 'Preview bytes must match original WAV exactly');

    // 8. Restore single audio item -> returns to exact original slot & reappears in published audio overrides
    const restoredAud = store.restoreFromRecycleBin(delAud.binEntry.id, 'dev_owner');
    assert.equal(restoredAud.ok, true);
    if (!restoredAud.ok) throw new Error('unreachable');
    assert.equal(restoredAud.override.itemKey, questionKey);
    assert.equal(restoredAud.override.audio?.filename, delAud.binEntry.filename);
    assert.equal(
      store.getPublishedAudioOverrides().some((a) => a.itemKey === questionKey),
      true,
      'Restored audio must reappear in published overrides',
    );

    // 9. Restore All remaining Recycle Bin items
    const restoreAllRes = store.restoreAllFromRecycleBin('dev_owner');
    assert.ok(restoreAllRes.restoredCount >= 3, 'Restore All should restore remaining deleted items');
    assert.ok(store.getItemOverride(questionKey)?.image, 'Image should be restored');
    assert.ok(store.getItemOverride(questionKey)?.video, 'Video should be restored');

    // 10. Soft-delete opt0 audio, verify permanent delete requires confirm=true, and verify persistence across restart
    const delOpt0 = store.softDeleteItemMedia({ itemKey: opt0Key, kind: 'audio', actor: 'dev_owner' });
    assert.equal(delOpt0.ok, true);
    if (!delOpt0.ok) throw new Error('unreachable');
    const opt0RecyclePath = path.join(store.recycleDir, delOpt0.binEntry.filename);
    assert.equal(fs.existsSync(opt0RecyclePath), true);

    const permFail = store.permanentlyDeleteFromRecycleBin(delOpt0.binEntry.id, false);
    assert.equal(permFail.ok, false);
    if (!permFail.ok) assert.equal(permFail.status, 400);
    assert.equal(fs.existsSync(opt0RecyclePath), true, 'Unconfirmed permanent delete must NOT remove file');

    const permOk = store.permanentlyDeleteFromRecycleBin(delOpt0.binEntry.id, true);
    assert.equal(permOk.ok, true);
    assert.equal(fs.existsSync(opt0RecyclePath), false, 'Confirmed permanent delete must remove file from disk');

    // Reload fresh store from disk to confirm atomic JSON persistence
    const reloaded = new ContextualMediaStore(tempRoot);
    assert.ok(reloaded.getItemOverride(questionKey)?.audio, 'Persisted question audio must survive restart');
    assert.ok(reloaded.getItemOverride(questionKey)?.image, 'Persisted question image must survive restart');
    assert.ok(reloaded.getItemOverride(questionKey)?.video, 'Persisted question video must survive restart');
    assert.equal(reloaded.getItemOverride(opt0Key), null, 'Permanently deleted option must stay absent after restart');

    console.log('✅ All 10 contextual media & 30-day Recycle Bin verification tests passed!');
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
}

runTests();
