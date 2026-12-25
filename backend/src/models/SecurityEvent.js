import mongoose from "mongoose";
import { DECISIONS,OPERATIONS,REASONS } from "../security/riskCore.js";
const schema=new mongoose.Schema({
 occurredAt:{type:Date,required:true,immutable:true},
 operation:{type:String,enum:OPERATIONS,required:true,immutable:true},
 decision:{type:String,enum:DECISIONS,required:true,immutable:true},
 score:{type:Number,min:0,max:100,required:true,immutable:true},
 reasons:{type:[{type:String,enum:REASONS}],required:true,immutable:true},
 actorId:{type:String,maxlength:24,default:null,immutable:true},
 requestId:{type:String,maxlength:36,default:null,immutable:true},
 reference:{type:String,maxlength:36,default:null,immutable:true},
 amountPaise:{type:Number,min:1,default:null,immutable:true}
},{collection:"security_events",versionKey:false,strict:"throw",bufferCommands:false});
schema.index({occurredAt:-1,_id:-1});
schema.index({decision:1,occurredAt:-1,_id:-1});
schema.index({operation:1,occurredAt:-1,_id:-1});
export default mongoose.model("SecurityEvent",schema);
