/* @flow */

import { parseLocalDate } from '../../../utils/localization';
import { Case } from '../Case';
import type { CaseConditions, CaseFields } from '../Case';

const options = [
	['before', '<'],
	['on or after', '>='],
];

export class Date extends Case {
	static text = 'Date';

	static defaultConditions: CaseConditions = { op: '<', date: '2020-12-30' };
	static fields: CaseFields = ['today is ', { type: 'select', options, id: 'op' }, ' ', { type: 'text', id: 'date' }];

	value: { op: string, date: number } = { op: this.conditions.op, date: parseLocalDate(this.conditions.date).getTime() };

	isValid(): boolean { return !Number.isNaN(this.value.date); }

	evaluate(): null | boolean {
		return (this.value.op === '<') === (globalThis.Date.now() < this.value.date);
	}
}
