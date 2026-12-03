# Throughput Graph Fixes and Stall Visualization

- When: 2026-12-03
- Who: devin
- Machine: Windows
- Branch: main
- Stage: Fixing throughput graph display issues

## Goal
Fix throughput graph issues: time wrap causing straight lines, graph clearing on network profile change, and missing stall visualization.

## What Changed

### Time Wrap Gap Fix
**Files:** `frontend/src/features/watch/WatchPage.jsx`, `frontend/src/features/network/NetworkLabPage.jsx`

**Problem:** When the graph time wrapped from 60s back to 0s, a straight line was drawn connecting the last point to the first point across the entire graph.

**Solution:** Added detection for time wrap events (`point.time < history[index - 1].time`). When detected, the current path is stroked and a new path begins from the current point, creating a visual gap instead of a connecting line.

### Network Profile History Preservation
**File:** `frontend/src/features/watch/WatchPage.jsx`

**Problem:** When switching network profiles in demo videos, the entire stats (including history) were reset, clearing the graph.

**Solution:** Removed `setStats(initialStats())` from the profile selector's onChange handler. Now the graph continues when switching profiles, allowing users to see how the adaptive bitrate algorithm responds to changing network conditions.

### Stall Visualization
**Files:** `frontend/src/features/watch/WatchPage.jsx`, `frontend/src/features/network/NetworkLabPage.jsx`

**Problem:** Stalls were being logged but not visualized on the throughput graph, making it difficult to see when buffering occurred.

**Solution:** Added stall tracking and visualization:

**WatchPage.jsx (uploaded videos):**
- Added `stalled` to `realMetrics` state
- Detect stalls when buffer ≤ 0.1 seconds
- Add `stalled` flag to history entries
- Draw vertical red bars (`--warn` color) on the graph at stall positions

**NetworkLabPage.jsx (simulated):**
- Draw stall markers based on `buffer === 0` from simulation data

## Issues Resolved

1. **Throughput graph shows straight line when time wraps from 60s to 0s**
   - Added gap detection to break the line and start a new path

2. **Graph clears when switching network profiles in demo videos**
   - Removed stats reset to preserve history across profile changes

3. **Stalls not visible on throughput graph**
   - Added vertical red bars to indicate when buffering occurred

## State Now
- ✅ Graph shows gaps instead of straight lines when time wraps
- ✅ Graph continues when switching network profiles
- ✅ Stalls are visualized as vertical red bars on the graph
- ✅ Both demo videos and uploaded videos show stall markers

## Testing Performed

### Testing Time Wrap Gap
1. Play a demo video
2. Wait for the graph to reach 60 seconds
3. Observe that a gap appears instead of a straight line connecting to the beginning

### Testing Network Profile Preservation
1. Play a demo video
2. Let the graph accumulate some data
3. Switch network profiles (e.g., from "Stable" to "Bandwidth drop")
4. Observe that the graph continues instead of clearing

### Testing Stall Visualization
**For demo videos:**
1. Select "Bandwidth drop" or "Delay and packet loss" network profile
2. Observe vertical red bars appearing when buffer depletes

**For uploaded videos:**
1. Play an uploaded video
2. Open DevTools (F12) → Network tab
3. Select "GPRS" or "Slow 3G" from throttling dropdown
4. Observe vertical red bars on the throughput graph when buffering occurs

## Commits
- `4e5d2b6` - fix: handle throughput graph time wrap and preserve history on profile change

## Files Modified
- `frontend/src/features/watch/WatchPage.jsx`
- `frontend/src/features/network/NetworkLabPage.jsx`
