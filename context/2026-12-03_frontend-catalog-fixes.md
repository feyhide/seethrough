# Frontend Catalog Data Fixes

- When: 2026-12-03 (after Kali setup)
- Who: kali
- Machine: Kali Linux
- Branch: main
- Stage: Testing frontend after setup

## Goal
Fix frontend import errors that prevented the app from starting after pulling the latest code on Kali.

## What Changed

### Frontend Catalog Data
- Created `frontend/src/data/catalog.js` with sample video catalog data extracted from seethrough.html reference
- Added exports: channels, palettes, videos, liveItems, categories, qualities
- Added missing `networkProfiles` export with bandwidth simulation profiles (stable, drop, recovery, lossy)
- Added missing `uploadSteps` export with video processing pipeline steps
- Fixed networkProfiles function name from `fn` to `bandwidth` to match simulation.js expectations
- Removed data/ and context/ from .gitignore to track documentation

### Video ID Type Mismatch Fix
- Fixed WatchPage.jsx to convert videoId from string to number when matching catalog videos
- Fixed HomePage.jsx and WatchPage.jsx to convert video.id to string when navigating to watch page
- This resolved "This video is not ready to play" error for sample catalog videos

## Issues Resolved

1. **Import Error: `../../data/catalog.js` doesn't exist**
   - Created the missing catalog.js file with all required data

2. **Import Error: `catalog.js` doesn't provide export named 'networkProfiles'**
   - Added networkProfiles export with bandwidth simulation functions

3. **Import Error: `catalog.js` doesn't provide export named 'uploadSteps'**
   - Added uploadSteps export with processing pipeline steps

4. **Runtime Error: `profile.bandwidth is not a function`**
   - Renamed networkProfiles function from `fn` to `bandwidth` to match simulation.js

5. **Runtime Error: Sample videos showing "This video is not ready to play"**
   - Fixed type mismatch: route parameter is string, catalog IDs are numbers

## State Now
- ✅ Frontend starts without import errors
- ✅ Sample catalog videos load correctly
- ✅ Network Lab page loads and runs simulations
- ✅ Watch page displays network profile selector for sample videos
- ✅ Authentication working (register/login)
- ✅ Upload flow working (video uploaded and processing)
- ✅ API and worker containers running

## Testing Performed
- API health check: curl http://127.0.0.1:8080/healthz
- Frontend dev server started on port 5173
- User registration and login successful
- Video upload successful (processing in worker)
- Sample catalog videos now load with ABR simulation
- Network Lab simulations working

## Commits
- `73c67ab` - chore: switch storage to AWS S3 and add frontend catalog data
- `73b9c6c` - fix: add missing networkProfiles export to catalog data
- `9a29258` - fix: add missing uploadSteps export to catalog data
- `0ceab7d` - fix: rename networkProfiles function from fn to bandwidth
- `2c59bba` - fix: convert videoId to number when matching sample catalog videos

## Files Modified
- frontend/src/data/catalog.js (created)
- frontend/src/features/watch/WatchPage.jsx (fixed videoId type)
- frontend/src/features/home/HomePage.jsx (fixed navigation)
- .gitignore (removed data/ and context/ exclusions)
