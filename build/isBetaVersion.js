export default function isBetaVersion(version) {
	return (Number(version.split('.')[1]) % 2) === 1;
};
