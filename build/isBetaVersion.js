/* @flow */

export default function isBetaVersion(version /*: string */) /*: boolean */ {
	return (Number(version.split('.')[1]) % 2) === 1;
};
