import type { Request,Response } from "express";
import {User} from "../models/user.model.js"
import bcrypt from 'bcrypt'
import jwt from 'jsonwebtoken'
function generateAccessToken(user:User):string{
    try{
        const token=jwt.sign(user,String(process.env.JWT_SECRET),{expiresIn:'30m'});
        return token;
        
    }
    catch(e)
    {
        console.log(e);
        return "";
    }

}

const register=async(req:Request,res:Response)=>{
    try {
        const {email,name,password,role}=req.body;
        const hashedPassword=await bcrypt.hash(password,12);
        const user=await User.create({
            email:email,
            name:name,
            passwordHash:String(hashedPassword),
            role:role   
        });
        const {passwordHash:passwordHash,...safeUser}=user.toObject();
        if(user)
        {
           return res.status(201).json({message:"User created successfully", user:safeUser});
        }
        return res.status(400).json({message:"use cannot resistred"})





        
    } catch (error) {
        console.log(error);
        return res.status(500).json({message:"Internal server error"});

        
    }

}
const login=async(req:Request,res:Response)=>{
    try {
        const {email,password}=req.body;
        const user=await User.findOne({email:email});
        if(user!=null)
        {
            const compare=await bcrypt.compare(user.passwordHash,password);
           if(compare)
           {
            
            const accessToken=generateAccessToken(user);
            return res.status(200).json({
                message:"successfully logged in",
                user:user,
                accessToken:accessToken
            })


           }
           else{
            return res.status(401).json({
                message:"password is incorrect"
            })


           }
        }
       
        


        
    } catch (error) {
        return res.status(500).json({
            message:"internal server error" ,
            error:error
        })
        
    }
}
export {register, login}