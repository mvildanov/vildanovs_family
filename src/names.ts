import type {Person} from './types';

/** Maiden surnames are separate data, formatted only for display. */
export function displayName(person?:Person):string {
 if(!person)return '';
 const maiden=person.maiden.trim();
 if(person.sex!=='F'||!maiden)return person.name;
 // Preserve the uncertainty already recorded in the archive without nested parentheses.
 const label=maiden.replace(/\s*\(предположительно\)\s*$/i,' — предположительно');
 return person.name+' ('+label+')';
}
export const normalizeSearch=(value:string)=>value.toLocaleLowerCase('ru').replace(/ё/g,'е');
