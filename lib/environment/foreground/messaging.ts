import { createMessageHandler } from '../utils/messaging';
import type { MessageHandler } from '../utils/messaging';
import { apiToPromise } from '../utils/api';

const _sendMessage = apiToPromise(chrome.runtime.sendMessage);

const {
	_handleMessage,
	sendMessage,
	addListener,
}: MessageHandler<void, void> = createMessageHandler<void, void>(obj => _sendMessage(obj));

chrome.runtime.onMessage.addListener((obj: any, sender: any, sendResponse: any) => _handleMessage(obj, sendResponse));

export {
	sendMessage,
	addListener,
};
