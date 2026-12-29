#!/bin/bash
#SBATCH -J hello
#SBATCH -p debug
#SBATCH -n 1
#SBATCH -t 00:05:00
#SBATCH -o %j.out

hostname
date
python3 my_homework.py
