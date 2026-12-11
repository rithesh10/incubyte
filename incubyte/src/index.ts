import express from 'express';
import dotenv from 'dotenv';
import cors from 'cors';
dotenv.config();
import bodyParser from 'body-parser';
import connectDB from './database/db.js';
const app=express();
app.use(cors());
app.use(express.json());
const startServer=()=>()=>{
    try{
        connectDB().then(()=>console.log("mongodb connected successfully")).catch(()=>{console.log("mongodb failed")});
        app.listen(process.env.PORT||4000,()=>{
            console.log("server started at port", process.env.PORT|| 4000);
        })
    }
    catch(e:any)
    {
        console.log(e);
    }
}
startServer();
