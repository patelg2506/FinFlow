export const errorHandler = (err, req, res, next) => {
 if(res.headersSent)return next(err);
 const statusCode=Number.isInteger(err.statusCode)&&err.statusCode>=400&&err.statusCode<=599?err.statusCode:500;
 // Do not serialize the raw URL/query, body, error, token or headers.
 console.error({event:"request_failed",requestId:req.requestId??null,statusCode});
 res.status(statusCode).json({success:false,
  message:statusCode>=500?"Internal server error":err.type==="entity.parse.failed"?"Invalid JSON request":(typeof err.message==="string"?err.message:"Request failed")});
};
