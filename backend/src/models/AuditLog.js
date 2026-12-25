import mongoose from "mongoose";
import { AUDIT_ACTIONS,AUDIT_OUTCOMES,AUDIT_EFFECTS,BROWSER_FAMILIES } from "../audit/auditCore.js";

const schema=new mongoose.Schema({
  requestId:{type:String,required:true,immutable:true,maxlength:36},
  correlationId:{type:String,required:true,immutable:true,maxlength:36},
  occurredAt:{type:Date,required:true,immutable:true},
  action:{type:String,enum:AUDIT_ACTIONS,required:true,immutable:true},
  route:{type:String,required:true,maxlength:100,immutable:true},
  method:{type:String,enum:["GET","POST","PATCH","DELETE"],required:true,immutable:true},
  outcome:{type:String,enum:AUDIT_OUTCOMES,required:true,immutable:true},
  httpStatus:{type:Number,min:100,max:599,default:null,immutable:true},
  durationMs:{type:Number,min:0,required:true,immutable:true},
  actorId:{type:String,default:null,maxlength:24,immutable:true},
  actorRole:{type:String,enum:["USER","ADMIN",null],default:null,immutable:true},
  targetType:{type:String,enum:["USER","LEDGER","TRANSFER","BENEFICIARY",null],default:null,immutable:true},
  targetId:{type:String,default:null,maxlength:36,immutable:true},
  effect:{type:String,enum:AUDIT_EFFECTS,default:"NONE",immutable:true},
  change:{type:String,enum:["ACTIVE","BLOCKED","USER","ADMIN",null],default:null,immutable:true},
  ipPrefix:{type:String,default:null,maxlength:50,immutable:true},
  browser:{type:String,enum:BROWSER_FAMILIES,required:true,immutable:true},
},{collection:"audit_logs",versionKey:false,strict:"throw",bufferCommands:false});
schema.index({requestId:1},{unique:true});
schema.index({occurredAt:-1,_id:-1});
schema.index({action:1,occurredAt:-1,_id:-1});
schema.index({outcome:1,occurredAt:-1,_id:-1});
schema.index({actorId:1,occurredAt:-1,_id:-1});
schema.index({correlationId:1,occurredAt:-1,_id:-1});
export default mongoose.model("AuditLog",schema);
