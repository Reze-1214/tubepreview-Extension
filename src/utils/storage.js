/**
 * TubePreview — Chrome Storage Utility Wrapper
 * Always async. Never access chrome.storage directly outside this module.
 */

export const getStorage = (key) =>
  new Promise((resolve) => {
    chrome.storage.local.get([key], (result) => resolve(result[key]));
  });

export const setStorage = (key, value) =>
  new Promise((resolve) => {
    chrome.storage.local.set({ [key]: value }, resolve);
  });

export const getMultiStorage = (keys) =>
  new Promise((resolve) => {
    chrome.storage.local.get(keys, resolve);
  });
