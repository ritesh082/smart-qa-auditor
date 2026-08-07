'use strict';

const { z } = require('zod');
const browserManager = require('../browser/browserManager');
const { successResult, errorResult } = require('../mcp-server/response');

/**
 * MCP tools for Playwright CLI Video Recording
 * - browser_start_video_recording: Starts recording browser session video (WebM format)
 * - browser_stop_video_recording: Stops video recording and flushes WebM file
 */
module.exports = function registerBrowserVideo(server) {
  server.tool(
    'browser_start_video_recording',
    'Start recording browser automation session as WebM video.',
    {
      name: z.string().optional().describe('Video identifier or session name'),
      path: z.string().optional().describe('Explicit target webm filepath (optional)'),
      outputDir: z.string().optional().describe('Target video directory (default: videos/)'),
      width: z.number().optional().describe('Viewport width for video (default: 1280)'),
      height: z.number().optional().describe('Viewport height for video (default: 800)'),
    },
    async (options = {}) => {
      try {
        const data = await browserManager.startVideoRecording(options);
        return successResult(data);
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  server.tool(
    'browser_stop_video_recording',
    'Stop video recording and flush the WebM video file.',
    {
      path: z.string().optional().describe('Custom target video file path (optional)'),
    },
    async (options = {}) => {
      try {
        const data = await browserManager.stopVideoRecording(options);
        return successResult(data);
      } catch (err) {
        return errorResult(err);
      }
    }
  );
};
