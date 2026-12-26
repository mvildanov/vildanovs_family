export type Person={id:string;name:string;sex:'M'|'F'|'U';gen:number;branch:'father'|'mother'|'both';birth:string;death:string;deceased?:boolean;place:string;maiden:string;bio:string;status:string;sources:string[];photo:string};
export type Family={id:string;partners:string[];children:string[];uncertain:boolean;parentageUnknown?:boolean;former?:boolean;marriageDate?:string;marriagePlace?:string;note:string};
export type Archive={revision:number;people:Person[];families:Family[]};
