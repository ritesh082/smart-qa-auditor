'use strict';

const registerBrowserOpen     = require('./browser.open');
const registerBrowserGoto     = require('./browser.goto');
const registerBrowserFind     = require('./browser.find');
const registerBrowserClick    = require('./browser.click');
const registerBrowserType     = require('./browser.type');
const registerBrowserRead     = require('./browser.read');
const registerBrowserWait     = require('./browser.wait');
const registerBrowserAskHuman = require('./browser.askHuman');
const registerBrowserResume   = require('./browser.resume');
const registerBrowserUpload   = require('./browser.upload');
const registerBrowserDownload = require('./browser.download');
const registerBrowserHealth   = require('./browser.health');
const registerBrowserCapabilities = require('./browser.capabilities');

module.exports = function registerTools(server) {
  registerBrowserOpen(server);
  registerBrowserGoto(server);
  registerBrowserFind(server);
  registerBrowserClick(server);
  registerBrowserType(server);
  registerBrowserRead(server);
  registerBrowserWait(server);
  registerBrowserAskHuman(server);
  registerBrowserResume(server);
  registerBrowserUpload(server);
  registerBrowserDownload(server);
  registerBrowserHealth(server);
  registerBrowserCapabilities(server);
};